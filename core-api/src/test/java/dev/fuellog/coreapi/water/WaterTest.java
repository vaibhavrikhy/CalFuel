package dev.fuellog.coreapi.water;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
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
import tools.jackson.databind.json.JsonMapper;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(TestcontainersConfig.class)
class WaterTest {

	static final UUID ALICE = UUID.fromString("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
	static final UUID OTHER = UUID.fromString("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb");
	static final String SETTINGS = """
			{"targetMl":2500,"unit":"oz","remind":true,"remindFrom":8,"remindTo":22,"remindEveryMin":90,"timeZone":"America/New_York"}""";

	@Autowired MockMvc mvc;
	@Autowired JsonMapper json;
	@Autowired JdbcClient jdbc;
	@Autowired UserDb userDb;

	static RequestPostProcessor as(UUID user) {
		return jwt().jwt(j -> j.subject(user.toString()));
	}

	static MockHttpServletRequestBuilder withJson(MockHttpServletRequestBuilder b, String body) {
		return b.contentType(MediaType.APPLICATION_JSON).content(body);
	}

	static String glass(String date, double ml) {
		return """
				{"date":"%s","loggedAt":"%sT10:00:00-05:00","ml":%s}""".formatted(date, date, ml);
	}

	UUID drink(UUID user, String date, double ml) throws Exception {
		String res = mvc.perform(withJson(post("/api/water"), glass(date, ml)).with(as(user)))
			.andExpect(status().isCreated())
			.andReturn().getResponse().getContentAsString();
		return UUID.fromString(json.readTree(res).get("id").asString());
	}

	@BeforeEach
	void clean() {
		jdbc.sql("truncate meals, skin_notes, profiles, water_logs, water_settings").update();
		for (UUID user : new UUID[] { ALICE, OTHER }) {
			jdbc.sql("""
					insert into profiles (user_id, display_name, age, sex, height_in, weight_lb, activity, goal)
					values (:u, 'Test', 27, 'm', 67, 185, 1.375, 'lose')""").param("u", user).update();
		}
	}

	@Test
	void logWaterSeeTheDayTotalAndUndo() throws Exception {
		drink(ALICE, "2026-12-08", 250);
		UUID bottle = drink(ALICE, "2026-12-08", 500);
		drink(ALICE, "2026-12-07", 1000);
		mvc.perform(get("/api/days/2026-12-08").with(as(ALICE)))
			.andExpect(jsonPath("$.water", hasSize(2)))
			.andExpect(jsonPath("$.totals.waterMl").value(750.0));
		mvc.perform(delete("/api/water/" + bottle).with(as(ALICE))).andExpect(status().isNoContent());
		mvc.perform(get("/api/days/2026-12-08").with(as(ALICE))).andExpect(jsonPath("$.totals.waterMl").value(250.0));
	}

	@Test
	void waterInputIsValidated() throws Exception {
		mvc.perform(withJson(post("/api/water"), glass("2026-12-08", 0)).with(as(ALICE)))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.fields.ml").exists());
		mvc.perform(withJson(post("/api/water"), glass("2026-12-08", 5001)).with(as(ALICE))).andExpect(status().isBadRequest());
		mvc.perform(withJson(post("/api/water"), "{\"date\":\"2026-12-08\",\"ml\":250}").with(as(ALICE))).andExpect(status().isBadRequest());
	}

	@Test
	void settingsDefaultThenSaveAndShowOnTheDay() throws Exception {
		mvc.perform(get("/api/water/settings").with(as(ALICE)))
			.andExpect(jsonPath("$.targetMl").doesNotExist())
			.andExpect(jsonPath("$.unit").value("ml"))
			.andExpect(jsonPath("$.remind").value(false));
		mvc.perform(withJson(put("/api/water/settings"), SETTINGS).with(as(ALICE)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.targetMl").value(2500));
		mvc.perform(withJson(put("/api/water/settings"), SETTINGS.replace("2500", "3000")).with(as(ALICE))).andExpect(status().isOk());
		mvc.perform(get("/api/days/2026-12-08").with(as(ALICE)))
			.andExpect(jsonPath("$.waterSettings.targetMl").value(3000))
			.andExpect(jsonPath("$.waterSettings.unit").value("oz"))
			.andExpect(jsonPath("$.waterSettings.remindEveryMin").value(90));
		mvc.perform(withJson(put("/api/water/settings"), SETTINGS.replace("2500", "null")).with(as(ALICE)))
			.andExpect(jsonPath("$.targetMl").doesNotExist());
	}

	@Test
	void settingsAreValidated() throws Exception {
		for (String bad : new String[] { SETTINGS.replace("2500", "100"), SETTINGS.replace("\"oz\"", "\"cups\""),
				SETTINGS.replace("\"remindTo\":22", "\"remindTo\":8"), SETTINGS.replace("90", "5"),
				SETTINGS.replace("America/New_York", "Mars/Olympus") }) {
			mvc.perform(withJson(put("/api/water/settings"), bad).with(as(ALICE))).andExpect(status().isBadRequest());
		}
	}

	@Test
	void usersCannotSeeOrUndoEachOthersWaterOrSettings() throws Exception {
		UUID aliceGlass = drink(ALICE, "2026-12-08", 250);
		mvc.perform(withJson(put("/api/water/settings"), SETTINGS).with(as(ALICE))).andExpect(status().isOk());

		mvc.perform(get("/api/days/2026-12-08").with(as(OTHER)))
			.andExpect(jsonPath("$.water", hasSize(0)))
			.andExpect(jsonPath("$.totals.waterMl").value(0.0))
			.andExpect(jsonPath("$.waterSettings.targetMl").doesNotExist());
		mvc.perform(get("/api/water/settings").with(as(OTHER))).andExpect(jsonPath("$.unit").value("ml"));
		mvc.perform(delete("/api/water/" + aliceGlass).with(as(OTHER))).andExpect(status().isNotFound());
		mvc.perform(get("/api/days/2026-12-08").with(as(ALICE))).andExpect(jsonPath("$.water", hasSize(1)));

		long logsSeenByOther = userDb.run(OTHER, j -> j.sql("select count(*) from water_logs").query(Long.class).single());
		long settingsSeenByOther = userDb.run(OTHER, j -> j.sql("select count(*) from water_settings").query(Long.class).single());
		int changedByOther = userDb.run(OTHER, j -> j.sql("update water_settings set target_ml = 250").update());
		long logsSeenByAlice = userDb.run(ALICE, j -> j.sql("select count(*) from water_logs").query(Long.class).single());
		assertThat(logsSeenByOther).isZero();
		assertThat(settingsSeenByOther).isZero();
		assertThat(changedByOther).isZero();
		assertThat(logsSeenByAlice).isEqualTo(1);
	}

}
