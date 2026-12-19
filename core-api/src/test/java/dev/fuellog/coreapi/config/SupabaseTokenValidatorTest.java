package dev.fuellog.coreapi.config;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.List;
import java.util.function.Consumer;

import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.jwt.Jwt;

class SupabaseTokenValidatorTest {

	private static final String BASE = "https://test-project.supabase.co";
	private final OAuth2TokenValidator<Jwt> validator = SecurityConfig.supabaseTokenValidator(BASE);

	private Jwt token(Consumer<Jwt.Builder> change) {
		Jwt.Builder b = Jwt.withTokenValue("t")
			.header("alg", "ES256")
			.issuer(BASE + "/auth/v1")
			.audience(List.of("authenticated"))
			.claim("role", "authenticated")
			.subject("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa")
			.issuedAt(Instant.now().minusSeconds(60))
			.expiresAt(Instant.now().plusSeconds(3600));
		change.accept(b);
		return b.build();
	}

	private boolean accepted(Consumer<Jwt.Builder> change) {
		return !validator.validate(token(change)).hasErrors();
	}

	@Test
	void acceptsASignedInSupabaseUser() {
		assertThat(accepted(b -> {
		})).isTrue();
	}

	@Test
	void rejectsTokensFromAnotherProject() {
		assertThat(accepted(b -> b.issuer("https://someone-else.supabase.co/auth/v1"))).isFalse();
	}

	@Test
	void rejectsAnonymousAndServiceTokens() {
		assertThat(accepted(b -> b.claim("role", "anon"))).isFalse();
		assertThat(accepted(b -> b.claim("role", "service_role"))).isFalse();
		assertThat(accepted(b -> b.audience(List.of("anon")))).isFalse();
	}

	@Test
	void rejectsExpiredTokens() {
		assertThat(accepted(b -> b.issuedAt(Instant.now().minusSeconds(7200)).expiresAt(Instant.now().minusSeconds(3600)))).isFalse();
	}

	@Test
	void rejectsASubjectThatIsNotAUserId() {
		assertThat(accepted(b -> b.subject("not-a-uuid"))).isFalse();
	}

}
