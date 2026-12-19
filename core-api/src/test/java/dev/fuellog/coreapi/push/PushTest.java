package dev.fuellog.coreapi.push;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import dev.fuellog.coreapi.TestcontainersConfig;
import dev.fuellog.coreapi.db.UserDb;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(TestcontainersConfig.class)
class PushTest {

	static final UUID ALICE = UUID.fromString("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
	static final UUID OTHER = UUID.fromString("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb");
	static final String APPLE = "https://web.push.apple.com/QGx1c2VyLXRva2Vu";

	@Autowired MockMvc mvc;
	@Autowired JdbcClient jdbc;
	@Autowired UserDb userDb;

	static RequestPostProcessor as(UUID user) {
		return jwt().jwt(j -> j.subject(user.toString()));
	}

	static MockHttpServletRequestBuilder withJson(MockHttpServletRequestBuilder b, String body) {
		return b.contentType(MediaType.APPLICATION_JSON).content(body);
	}

	static String sub(String endpoint) {
		return """
				{"endpoint":"%s","keys":{"p256dh":"BNcR-public-key","auth":"tBHI-auth"}}""".formatted(endpoint);
	}

	@BeforeEach
	void clean() {
		jdbc.sql("truncate push_subscriptions").update();
	}

	@Test
	void thePublicKeyIsServedToSignedInUsersOnly() throws Exception {
		mvc.perform(get("/api/push/key")).andExpect(status().isUnauthorized());
		mvc.perform(get("/api/push/key").with(as(ALICE))).andExpect(jsonPath("$.publicKey").value("test-public-key"));
	}

	@Test
	void subscribeOnceEvenIfThePhoneSendsItAgainThenUnsubscribe() throws Exception {
		mvc.perform(withJson(put("/api/push/subscription"), sub(APPLE)).with(as(ALICE))).andExpect(status().isNoContent());
		mvc.perform(withJson(put("/api/push/subscription"), sub(APPLE)).with(as(ALICE))).andExpect(status().isNoContent());
		assertThat(jdbc.sql("select count(*) from push_subscriptions where user_id = :u").param("u", ALICE).query(Long.class).single())
			.isEqualTo(1);
		mvc.perform(withJson(delete("/api/push/subscription"), "{\"endpoint\":\"" + APPLE + "\"}").with(as(ALICE)))
			.andExpect(status().isNoContent());
		assertThat(jdbc.sql("select count(*) from push_subscriptions").query(Long.class).single()).isZero();
	}

	@Test
	void onlyRealPushServicesAreAccepted() throws Exception {
		for (String bad : new String[] { "http://web.push.apple.com/x", "https://127.0.0.1:8090/estimate",
				"https://localhost/x", "https://web.push.apple.com.evil.example/x", "https://evil.example/web.push.apple.com",
				"https://user@web.push.apple.com/x", "https://web.push.apple.com:8443/x", "not a url" }) {
			mvc.perform(withJson(put("/api/push/subscription"), sub(bad)).with(as(ALICE))).andExpect(status().isBadRequest());
		}
		assertThat(jdbc.sql("select count(*) from push_subscriptions").query(Long.class).single()).isZero();
		assertThat(PushEndpoints.isAllowed("https://fcm.googleapis.com/fcm/send/abc")).isTrue();
		assertThat(PushEndpoints.isAllowed("https://updates.push.services.mozilla.com/wpush/v2/abc")).isTrue();
	}

	@Test
	void usersCannotSeeRemoveOrTakeOverEachOthersSubscriptions() throws Exception {
		mvc.perform(withJson(put("/api/push/subscription"), sub(APPLE)).with(as(ALICE))).andExpect(status().isNoContent());

		mvc.perform(withJson(delete("/api/push/subscription"), "{\"endpoint\":\"" + APPLE + "\"}").with(as(OTHER)))
			.andExpect(status().isNoContent());
		mvc.perform(withJson(put("/api/push/subscription"), sub(APPLE).replace("tBHI-auth", "stolen")).with(as(OTHER)))
			.andExpect(status().isConflict());
		String owner = jdbc.sql("select user_id::text from push_subscriptions where endpoint = :e").param("e", APPLE)
			.query(String.class).single();
		String auth = jdbc.sql("select keys->>'auth' from push_subscriptions where endpoint = :e").param("e", APPLE)
			.query(String.class).single();
		assertThat(owner).isEqualTo(ALICE.toString());
		assertThat(auth).isEqualTo("tBHI-auth");

		long seenByOther = userDb.run(OTHER, j -> j.sql("select count(*) from push_subscriptions").query(Long.class).single());
		assertThat(seenByOther).isZero();
	}

}
