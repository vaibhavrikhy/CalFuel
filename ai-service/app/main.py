import hmac
import json
import logging
import time
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

import httpx
from fastapi import Depends, FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import ValidationError

from . import flare
from .coach import coach_messages
from .config import Settings, get_settings
from .estimator import estimate
from .models import CoachRequest, EstimateRequest, FlareAnalysis, FlareRequest, MealEstimate
from .prompts.build import flare_explain_prompt
from .providers import Image, Provider, ProviderError, RateLimited, make_provider

log = logging.getLogger("ai")
if not log.handlers:
    _h = logging.StreamHandler()
    _h.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(name)s: %(message)s"))
    log.addHandler(_h)
    log.setLevel(logging.INFO)

RATE_LIMITED = "The free AI limit was reached. Wait a minute and try again."
MODEL_FAILED = "Couldn't get an answer from the AI right now. Try again, or enter the numbers by hand."
COACH_FAILED = "The coach couldn't answer right now. Try again in a moment."


def _sniff(data: bytes) -> str | None:
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if len(data) > 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return None


def create_app(settings: Settings | None = None, provider: Provider | None = None) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        s = settings or get_settings()
        async with httpx.AsyncClient(timeout=s.request_timeout_s) as client:
            app.state.settings = s
            app.state.provider = provider or make_provider(s, client)
            log.info("ai-service ready, provider=%s", app.state.provider.name)
            yield

    app = FastAPI(title="ai-service", lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)

    def require_token(request: Request) -> None:
        expected = request.app.state.settings.ai_service_token
        got = request.headers.get("authorization", "")
        if not hmac.compare_digest(got.encode(), f"Bearer {expected}".encode()):
            raise HTTPException(status_code=401, detail="Unauthorized")

    def provider_of(request: Request) -> Provider:
        return request.app.state.provider

    @app.exception_handler(RequestValidationError)
    async def _invalid(_: Request, e: RequestValidationError) -> JSONResponse:
        fields = sorted({".".join(str(p) for p in err["loc"] if p != "body") for err in e.errors()})
        log.warning("invalid request, fields: %s", fields)
        return JSONResponse(status_code=422, content={"error": "The request isn't valid.", "fields": fields})

    @app.exception_handler(HTTPException)
    async def _http(_: Request, e: HTTPException) -> JSONResponse:
        return JSONResponse(status_code=e.status_code, content={"error": e.detail})

    @app.exception_handler(RateLimited)
    async def _limited(_: Request, e: RateLimited) -> JSONResponse:
        return JSONResponse(status_code=429, content={"error": RATE_LIMITED})

    @app.exception_handler(ProviderError)
    async def _failed(_: Request, e: ProviderError) -> JSONResponse:
        log.warning("provider error: %s", e)
        return JSONResponse(status_code=502, content={"error": MODEL_FAILED})

    @app.exception_handler(httpx.HTTPError)
    async def _unreachable(_: Request, e: httpx.HTTPError) -> JSONResponse:
        log.warning("provider unreachable: %s", type(e).__name__)
        return JSONResponse(status_code=502, content={"error": MODEL_FAILED})

    @app.get("/health")
    async def health() -> dict:
        return {"status": "ok"}

    @app.post("/estimate", dependencies=[Depends(require_token)])
    async def post_estimate(
        request: Request,
        request_json: str = Form(alias="request", max_length=100_000),
        photos: list[UploadFile] = File(default=[]),
        provider: Provider = Depends(provider_of),
    ) -> MealEstimate:
        s: Settings = request.app.state.settings
        try:
            req = EstimateRequest.model_validate_json(request_json)
        except ValidationError as e:
            log.warning("invalid estimate request, fields: %s", sorted({".".join(str(p) for p in err["loc"]) for err in e.errors()}))
            raise HTTPException(status_code=422, detail="The request isn't valid.") from None
        if len(photos) > s.max_photos:
            log.warning("estimate refused: %d photos, at most %d", len(photos), s.max_photos)
            raise HTTPException(status_code=422, detail=f"At most {s.max_photos} photos.")
        images: list[Image] = []
        for p in photos:
            data = await p.read(s.max_photo_bytes + 1)
            if len(data) > s.max_photo_bytes:
                log.warning("estimate refused: a photo is over %d bytes", s.max_photo_bytes)
                raise HTTPException(status_code=413, detail="A photo is too large.")
            mime = _sniff(data)
            if mime is None:
                log.warning("estimate refused: a photo isn't JPEG, PNG or WebP (%d bytes)", len(data))
                raise HTTPException(status_code=422, detail="Photos must be JPEG, PNG or WebP.")
            images.append(Image(mime, data))
        if not req.text.strip() and not images:
            log.warning("estimate refused: no description and no photo")
            raise HTTPException(status_code=422, detail="Describe the meal or add a photo.")
        started = time.monotonic()
        outcome = "failed"
        try:
            result = await estimate(provider, req, images)
            outcome = "ok" if result.isFood else "not food"
            return result
        finally:
            log.info("estimate %s in %.1f s (%d photos)", outcome, time.monotonic() - started, len(images))

    @app.post("/coach", dependencies=[Depends(require_token)])
    async def post_coach(req: CoachRequest, provider: Provider = Depends(provider_of)) -> StreamingResponse:
        messages = coach_messages(req)

        async def events() -> AsyncIterator[str]:
            try:
                async for piece in provider.stream_text(messages):
                    yield f"data: {json.dumps({'text': piece})}\n\n"
                yield "event: done\ndata: {}\n\n"
            except RateLimited:
                yield f"event: error\ndata: {json.dumps({'error': RATE_LIMITED})}\n\n"
            except (ProviderError, httpx.HTTPError) as e:
                log.warning("coach provider error: %s", type(e).__name__ if isinstance(e, httpx.HTTPError) else e)
                yield f"event: error\ndata: {json.dumps({'error': COACH_FAILED})}\n\n"

        return StreamingResponse(events(), media_type="text/event-stream", headers={"Cache-Control": "no-store"})

    @app.post("/flare-analysis", dependencies=[Depends(require_token)])
    async def post_flare(req: FlareRequest, provider: Provider = Depends(provider_of)) -> FlareAnalysis:
        suspects, flares, calm = flare.analyse(req)
        enough = flares >= flare.MIN_FLARES
        summary = flare.plain_summary(suspects, flares)
        if enough and suspects and req.explain:
            summary = await _explain(provider, suspects, flares, calm) or summary
        return FlareAnalysis(enoughData=enough, flareCount=flares, calmCount=calm, suspects=suspects, summary=summary)

    async def _explain(provider: Provider, suspects, flares: int, calm: int) -> str | None:
        prompt = flare_explain_prompt(suspects, flares, calm)
        for _ in (1, 2):
            try:
                text = json.loads(await provider.generate_json(prompt, []))["summary"]
                if isinstance(text, str) and 0 < len(text.strip()) <= 2000:
                    return text.strip()
            except RateLimited:
                return None
            except (ProviderError, ValueError, KeyError, TypeError):
                continue
            except httpx.HTTPError:
                return None
        return None

    return app


app = create_app()
