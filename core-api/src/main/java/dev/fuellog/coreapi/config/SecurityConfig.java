package dev.fuellog.coreapi.config;

import java.util.Arrays;
import java.util.List;
import java.util.UUID;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.jose.jws.SignatureAlgorithm;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtClaimValidator;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

@Configuration
public class SecurityConfig {

	@Bean
	SecurityFilterChain api(HttpSecurity http) throws Exception {
		http
			.csrf(csrf -> csrf.disable())
			.cors(Customizer.withDefaults())
			.sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
			.authorizeHttpRequests(a -> a
				.requestMatchers(HttpMethod.GET, "/api/health").permitAll()
				.anyRequest().authenticated())
			.oauth2ResourceServer(o -> o.jwt(Customizer.withDefaults()));
		return http.build();
	}

	@Bean
	JwtDecoder jwtDecoder(@Value("${app.supabase-url}") String supabaseUrl) {
		if (supabaseUrl == null || supabaseUrl.isBlank()) {
			throw new IllegalStateException("SUPABASE_URL is not set.");
		}
		String base = supabaseUrl.replaceAll("/+$", "");
		NimbusJwtDecoder decoder = NimbusJwtDecoder
			.withJwkSetUri(base + "/auth/v1/.well-known/jwks.json")
			.jwsAlgorithm(SignatureAlgorithm.ES256)
			.build();
		decoder.setJwtValidator(supabaseTokenValidator(base));
		return decoder;
	}

	public static OAuth2TokenValidator<Jwt> supabaseTokenValidator(String supabaseBaseUrl) {
		return new DelegatingOAuth2TokenValidator<>(
			JwtValidators.createDefaultWithIssuer(supabaseBaseUrl + "/auth/v1"),
			new JwtClaimValidator<List<String>>("aud", aud -> aud != null && aud.contains("authenticated")),
			new JwtClaimValidator<String>("role", "authenticated"::equals),
			new JwtClaimValidator<String>("sub", SecurityConfig::isUuid));
	}

	private static boolean isUuid(String s) {
		try {
			UUID.fromString(s);
			return true;
		}
		catch (RuntimeException e) {
			return false;
		}
	}

	@Bean
	CorsConfigurationSource corsConfigurationSource(@Value("${app.web-origins}") String origins) {
		CorsConfiguration cors = new CorsConfiguration();
		cors.setAllowedOrigins(Arrays.stream(origins.split(",")).map(String::trim).filter(s -> !s.isEmpty()).toList());
		cors.setAllowedMethods(List.of("GET", "POST", "PUT", "DELETE"));
		cors.setAllowedHeaders(List.of("Authorization", "Content-Type"));
		cors.setMaxAge(3600L);
		UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
		source.registerCorsConfiguration("/api/**", cors);
		return source;
	}

}
