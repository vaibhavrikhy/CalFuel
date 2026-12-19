package dev.fuellog.coreapi.push;

import java.util.Map;
import java.util.UUID;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import dev.fuellog.coreapi.db.UserDb;
import dev.fuellog.coreapi.web.BadRequestException;
import dev.fuellog.coreapi.web.CurrentUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import tools.jackson.databind.json.JsonMapper;

@RestController
@RequestMapping("/api/push")
public class PushController {

	public record Keys(@NotBlank @Size(max = 200) String p256dh, @NotBlank @Size(max = 100) String auth) {
	}

	public record Subscription(@NotBlank @Size(max = 1000) String endpoint, @NotNull @Valid Keys keys) {
	}

	public record Unsubscribe(@NotBlank @Size(max = 1000) String endpoint) {
	}

	private final UserDb db;
	private final JsonMapper json;
	private final String publicKey;

	public PushController(UserDb db, JsonMapper json, @Value("${app.vapid-public-key:}") String publicKey) {
		this.db = db;
		this.json = json;
		this.publicKey = publicKey;
	}

	@GetMapping("/key")
	ResponseEntity<Map<String, String>> key() {
		if (publicKey.isBlank()) {
			return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(Map.of("error", "Reminders aren't set up yet."));
		}
		return ResponseEntity.ok(Map.of("publicKey", publicKey));
	}

	@PutMapping("/subscription")
	ResponseEntity<Void> subscribe(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody Subscription in) {
		if (!PushEndpoints.isAllowed(in.endpoint())) {
			throw new BadRequestException("That isn't a push notification address this app accepts.");
		}
		UUID userId = CurrentUser.id(jwt);
		try {
			db.run(userId, jdbc -> jdbc.sql("""
					insert into push_subscriptions (user_id, endpoint, keys) values (:uid, :endpoint, cast(:keys as jsonb))
					on conflict (endpoint) do update set keys = excluded.keys
					""")
				.param("uid", userId)
				.param("endpoint", in.endpoint())
				.param("keys", json.writeValueAsString(in.keys()))
				.update());
		}
		catch (DataAccessException e) {
			if (!refusedByRowSecurity(e)) {
				throw e;
			}
			return ResponseEntity.status(HttpStatus.CONFLICT).build();
		}
		return ResponseEntity.noContent().build();
	}

	private static boolean refusedByRowSecurity(Throwable e) {
		for (Throwable t = e; t != null; t = t.getCause()) {
			if (t instanceof java.sql.SQLException s && "42501".equals(s.getSQLState())) {
				return true;
			}
		}
		return false;
	}

	@DeleteMapping("/subscription")
	ResponseEntity<Void> unsubscribe(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody Unsubscribe in) {
		UUID userId = CurrentUser.id(jwt);
		db.run(userId, jdbc -> jdbc.sql("delete from push_subscriptions where endpoint = :endpoint and user_id = :uid")
			.param("endpoint", in.endpoint())
			.param("uid", userId)
			.update());
		return ResponseEntity.noContent().build();
	}

}
