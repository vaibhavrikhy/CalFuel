package dev.fuellog.coreapi.ai;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.UncheckedIOException;
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;

import dev.fuellog.coreapi.ai.AiPayloads.CoachRequest;
import dev.fuellog.coreapi.ai.AiPayloads.EstimateRequest;
import dev.fuellog.coreapi.ai.AiPayloads.FlareAnalysis;
import dev.fuellog.coreapi.ai.AiPayloads.FlareRequest;
import dev.fuellog.coreapi.ai.AiPayloads.MealEstimate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

@Component
public class AiClient {

	public record Photo(byte[] data, String contentType) {
	}

	private final RestClient http;
	private final JsonMapper json;
	private final boolean configured;

	public AiClient(@Value("${app.ai-service-url}") String baseUrl, @Value("${app.ai-service-token}") String token,
			JsonMapper json) {
		this.json = json;
		this.configured = token != null && !token.isBlank();
		HttpClient jdk = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).connectTimeout(Duration.ofSeconds(5)).build();
		JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(jdk);
		factory.setReadTimeout(Duration.ofSeconds(120));
		this.http = RestClient.builder()
			.baseUrl(baseUrl.replaceAll("/+$", ""))
			.requestFactory(factory)
			.defaultHeader(HttpHeaders.AUTHORIZATION, "Bearer " + (token == null ? "" : token))
			.build();
	}

	public MealEstimate estimate(EstimateRequest req, List<Photo> photos) {
		MultiValueMap<String, Object> parts = new LinkedMultiValueMap<>();
		HttpHeaders jsonPart = new HttpHeaders();
		jsonPart.setContentType(MediaType.APPLICATION_JSON);
		parts.add("request", new HttpEntity<>(json.writeValueAsString(req), jsonPart));
		for (int i = 0; i < photos.size(); i++) {
			Photo p = photos.get(i);
			String name = "photo" + i;
			HttpHeaders h = new HttpHeaders();
			h.setContentType(MediaType.parseMediaType(p.contentType()));
			h.setContentDispositionFormData("photos", name);
			parts.add("photos", new HttpEntity<>(new ByteArrayResource(p.data()) {
				@Override
				public String getFilename() {
					return name;
				}
			}, h));
		}
		String body = call(() -> http.post().uri("/estimate").contentType(MediaType.MULTIPART_FORM_DATA).body(parts),
				"/estimate");
		return json.readValue(body, MealEstimate.class);
	}

	public FlareAnalysis flareAnalysis(FlareRequest req) {
		String body = call(() -> http.post()
			.uri("/flare-analysis")
			.contentType(MediaType.APPLICATION_JSON)
			.body(json.writeValueAsString(req)), "/flare-analysis");
		return json.readValue(body, FlareAnalysis.class);
	}

	public void streamCoach(CoachRequest req, OutputStream out) {
		if (!configured) {
			writeError(out, COACH_NOT_SET_UP);
			return;
		}
		try {
			http.post()
				.uri("/coach")
				.contentType(MediaType.APPLICATION_JSON)
				.body(json.writeValueAsString(req))
				.exchange((request, response) -> {
					int status = response.getStatusCode().value();
					if (status != 200) {
						writeError(out, status == 429 ? errorFrom(status, readAll(response.getBody())).getMessage() : COACH_FAILED);
						return null;
					}
					try (InputStream in = response.getBody()) {
						byte[] buf = new byte[1024];
						int n;
						while ((n = in.read(buf)) != -1) {
							out.write(buf, 0, n);
							out.flush();
						}
					}
					return null;
				});
		}
		catch (ResourceAccessException e) {
			writeErrorQuietly(out, isRefused(e) ? COACH_UNREACHABLE : COACH_SLOW);
		}
	}

	static final String COACH_NOT_SET_UP = "The coach isn't set up yet.";
	static final String COACH_UNREACHABLE = "The coach isn't available right now (the AI service isn't running). Try again in a moment.";
	static final String COACH_SLOW = "The coach took too long to answer. Try again in a moment.";
	static final String COACH_FAILED = "The coach couldn't answer right now. Try again in a moment.";

	private static boolean isRefused(Throwable e) {
		for (Throwable t = e; t != null; t = t.getCause()) {
			if (t instanceof java.net.ConnectException || t instanceof java.net.http.HttpConnectTimeoutException) {
				return true;
			}
		}
		return false;
	}

	private void writeErrorQuietly(OutputStream out, String message) {
		try {
			writeError(out, message);
		}
		catch (UncheckedIOException ignored) {
		}
	}

	private interface Spec {

		RestClient.RequestBodySpec get();

	}

	private String call(Spec spec, String path) {
		if (!configured) {
			throw AiException.notSetUp();
		}
		try {
			return spec.get().exchange((request, response) -> {
				int status = response.getStatusCode().value();
				String body = readAll(response.getBody());
				if (status == 200) {
					return body;
				}
				throw errorFrom(status, body);
			});
		}
		catch (ResourceAccessException e) {
			throw AiException.unreachable();
		}
	}

	private AiException errorFrom(int status, String body) {
		String message = "Couldn't get an answer from the AI right now. Try again, or enter the numbers by hand.";
		try {
			JsonNode node = json.readTree(body);
			if (node.hasNonNull("error") && status != 401 && status != 422) {
				message = node.get("error").asString();
			}
		}
		catch (RuntimeException ignored) {
		}
		if (status == 429) {
			return new AiException(HttpStatus.TOO_MANY_REQUESTS, message);
		}
		if (status == 422 || status == 413) {
			return new AiException(HttpStatus.BAD_REQUEST, "The AI couldn't read that. Check the photos and description.");
		}
		return new AiException(HttpStatus.BAD_GATEWAY, message);
	}

	private static String readAll(InputStream in) {
		try (in) {
			return new String(in.readAllBytes(), StandardCharsets.UTF_8);
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}

	private void writeError(OutputStream out, String message) {
		try {
			out.write(("event: error\ndata: " + json.writeValueAsString(java.util.Map.of("error", message)) + "\n\n")
				.getBytes(StandardCharsets.UTF_8));
			out.flush();
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}

}
