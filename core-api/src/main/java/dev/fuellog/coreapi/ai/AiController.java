package dev.fuellog.coreapi.ai;

import java.io.IOException;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.servlet.mvc.method.annotation.StreamingResponseBody;

import dev.fuellog.coreapi.ai.AiPayloads.AiProfile;
import dev.fuellog.coreapi.ai.AiPayloads.AiTargets;
import dev.fuellog.coreapi.ai.AiPayloads.ChatTurn;
import dev.fuellog.coreapi.ai.AiPayloads.CoachRequest;
import dev.fuellog.coreapi.ai.AiPayloads.DayTotal;
import dev.fuellog.coreapi.ai.AiPayloads.EstimateRequest;
import dev.fuellog.coreapi.ai.AiPayloads.FlareAnalysis;
import dev.fuellog.coreapi.ai.AiPayloads.FlareRequest;
import dev.fuellog.coreapi.ai.AiPayloads.LoggedMeal;
import dev.fuellog.coreapi.ai.AiPayloads.MealEstimate;
import dev.fuellog.coreapi.ai.AiPayloads.SkinEntry;
import dev.fuellog.coreapi.meals.Meal;
import dev.fuellog.coreapi.meals.MealInput;
import dev.fuellog.coreapi.meals.MealItem;
import dev.fuellog.coreapi.meals.MealRepository;
import dev.fuellog.coreapi.profile.Profile;
import dev.fuellog.coreapi.profile.ProfileRepository;
import dev.fuellog.coreapi.profile.Targets;
import dev.fuellog.coreapi.skin.SkinNote;
import dev.fuellog.coreapi.skin.SkinNoteRepository;
import dev.fuellog.coreapi.web.BadRequestException;
import dev.fuellog.coreapi.web.CurrentUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

@RestController
@RequestMapping("/api")
public class AiController {

	public record CoachInput(@NotBlank @Size(max = 1000) String question, @Valid @Size(max = 8) List<Turn> history,
			@NotNull LocalDate today, @NotNull OffsetDateTime now) {
	}

	public record Turn(@NotBlank String role, @NotNull @Size(max = 4000) String content) {
	}

	public record FlareInput(@NotNull LocalDate today) {
	}

	static final int MAX_PHOTOS = 4;
	static final long MAX_PHOTO_BYTES = 5L * 1024 * 1024;
	static final int FLARE_DAYS = 180;

	private static final Logger log = LoggerFactory.getLogger(AiController.class);

	private final AiClient ai;
	private final MealRepository meals;
	private final SkinNoteRepository skin;
	private final ProfileRepository profiles;

	public AiController(AiClient ai, MealRepository meals, SkinNoteRepository skin, ProfileRepository profiles) {
		this.ai = ai;
		this.meals = meals;
		this.skin = skin;
		this.profiles = profiles;
	}

	@PostMapping(path = "/meals/estimate", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	ResponseEntity<Meal> estimate(@AuthenticationPrincipal Jwt jwt, @RequestParam(defaultValue = "") String text,
			@RequestParam LocalDate date, @RequestParam OffsetDateTime eatenAt,
			@RequestParam(name = "photos", required = false) List<MultipartFile> photos) throws IOException {
		UUID userId = CurrentUser.id(jwt);
		List<MultipartFile> files = photos == null ? List.of() : photos.stream().filter(f -> !f.isEmpty()).toList();
		if (text.length() > 2000) {
			throw new BadRequestException("That description is too long.");
		}
		if (files.size() > MAX_PHOTOS) {
			throw new BadRequestException("Add at most " + MAX_PHOTOS + " photos.");
		}
		if (text.isBlank() && files.isEmpty()) {
			throw new BadRequestException("Describe the meal or add a photo.");
		}
		List<AiClient.Photo> checked = new ArrayList<>();
		for (MultipartFile f : files) {
			if (f.getSize() > MAX_PHOTO_BYTES) {
				throw new BadRequestException("A photo is too large (5 MB at most).");
			}
			String type = f.getContentType() == null ? "" : f.getContentType();
			if (!List.of("image/jpeg", "image/png", "image/webp").contains(type)) {
				throw new BadRequestException("Photos must be JPEG, PNG or WebP.");
			}
			checked.add(new AiClient.Photo(f.getBytes(), type));
		}

		long started = System.nanoTime();
		long aiMs = -1;
		String outcome = "failed";
		try {
			Profile p = profile(userId);
			EstimateRequest req = new EstimateRequest(text.strip(), aiProfile(p, false), logged(meals.onDay(userId, date)));
			long aiStarted = System.nanoTime();
			MealEstimate e = ai.estimate(req, checked);
			aiMs = (System.nanoTime() - aiStarted) / 1_000_000;
			if (!e.isFood()) {
				outcome = "not food";
				throw new BadRequestException(e.note().isBlank() ? "That doesn't look like food." : e.note());
			}
			List<MealItem> items = e.items().stream().limit(30).map(i -> new MealItem(clip(i.name(), 200), i.kcal())).toList();
			MealInput in = new MealInput(date, eatenAt, clip(e.label().isBlank() ? "Meal" : e.label(), 200), text.strip(), items,
					e.kcal(), e.protein(), e.carbs(), e.fat(), e.sugar(), e.alcoholStd(), clip(e.assumptions(), 1000), clip(e.note(), 1000));
			Meal saved = meals.insert(userId, in, e.provider());
			outcome = "saved";
			return ResponseEntity.status(HttpStatus.CREATED).body(saved);
		}
		finally {
			log.info("estimate {} in {} ms (AI {} ms, {} photos)", outcome, (System.nanoTime() - started) / 1_000_000, aiMs,
					checked.size());
		}
	}

	@PostMapping(path = "/coach", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
	ResponseEntity<StreamingResponseBody> coach(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody CoachInput in) {
		UUID userId = CurrentUser.id(jwt);
		List<ChatTurn> history = in.history() == null ? List.of()
				: in.history().stream()
					.filter(t -> t.role().equals("user") || t.role().equals("assistant"))
					.map(t -> new ChatTurn(t.role(), t.content()))
					.toList();
		LocalDate today = in.today();
		List<DayTotal> week = new ArrayList<>();
		var totals = meals.totalsBetween(userId, today.minusDays(6), today);
		for (var t : totals) {
			week.add(new DayTotal(t.date().toString(), t.kcal(), t.protein(), t.alcoholStd()));
		}
		CoachRequest req = new CoachRequest(in.question().strip(), history, aiProfile(profile(userId), true), in.now(),
				logged(meals.onDay(userId, today)), week, logged(meals.between(userId, today.minusDays(29), today)),
				skinEntries(skin.between(userId, today.minusDays(29), today)));
		StreamingResponseBody body = out -> ai.streamCoach(req, out);
		return ResponseEntity.ok().header("Cache-Control", "no-store").contentType(MediaType.TEXT_EVENT_STREAM).body(body);
	}

	@PostMapping("/flare-analysis")
	FlareAnalysis flare(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody FlareInput in) {
		UUID userId = CurrentUser.id(jwt);
		LocalDate from = in.today().minusDays(FLARE_DAYS - 1);
		return ai.flareAnalysis(new FlareRequest(logged(meals.between(userId, from, in.today())),
				skinEntries(skin.between(userId, from, in.today())), true));
	}

	private Profile profile(UUID userId) {
		return profiles.require(userId);
	}

	private static AiProfile aiProfile(Profile p, boolean withHealthNotes) {
		Targets t = Targets.of(p);
		return new AiProfile(p.age(), p.sex(), p.heightIn(), p.weightLb(), p.goal(),
				withHealthNotes ? p.healthNotes() : "", new AiTargets(t.kcal(), t.protein(), t.carbs(), t.fat()));
	}

	private static List<LoggedMeal> logged(List<Meal> list) {
		return list.stream()
			.map(m -> new LoggedMeal(m.eatenAt(), clip(m.label(), 200), m.kcal(), m.protein(), m.alcoholStd(),
					m.items().stream().limit(30).map(i -> clip(i.name(), 200)).toList()))
			.toList();
	}

	private static List<SkinEntry> skinEntries(List<SkinNote> list) {
		return list.stream()
			.map(n -> new SkinEntry(n.notedAt(), n.severity(),
					n.score() != null ? n.score() : n.severity() == null ? null : SkinNote.scoreFromSeverity(n.severity()),
					n.text(), n.tags()))
			.toList();
	}

	private static String clip(String s, int max) {
		String v = s == null ? "" : s.strip();
		return v.length() <= max ? v : v.substring(0, max);
	}

}
