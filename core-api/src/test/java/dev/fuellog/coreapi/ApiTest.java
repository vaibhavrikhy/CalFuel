package dev.fuellog.coreapi;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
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

import dev.fuellog.coreapi.db.UserDb;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(TestcontainersConfig.class)
class ApiTest {

	static final UUID ALICE = UUID.fromString("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
	static final UUID OTHER = UUID.fromString("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb");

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

	@BeforeEach
	void clean() {
		jdbc.sql("truncate meals, skin_notes, profiles, water_logs, water_settings").update();
		for (UUID user : new UUID[] { ALICE, OTHER }) {
			jdbc.sql("""
					insert into profiles (user_id, display_name, age, sex, height_in, weight_lb, activity, goal)
					values (:u, 'Test', 27, 'm', 67, 185, 1.375, 'lose')""").param("u", user).update();
		}
	}

	String meal(String date, double kcal, double protein, double alcohol) {
		return """
				{"date":"%s","eatenAt":"%sT13:00:00+05:30","label":"Chicken salad","rawText":"chicken salad, 2 eggs",
				 "items":[{"name":"Chicken salad","kcal":%s}],"kcal":%s,"protein":%s,"carbs":12,"fat":30,"alcoholStd":%s}
				""".formatted(date, date, kcal, kcal, protein, alcohol);
	}

	UUID createMeal(UUID user, String body) throws Exception {
		String res = mvc.perform(withJson(post("/api/meals"), body).with(as(user)))
			.andExpect(status().isCreated())
			.andReturn().getResponse().getContentAsString();
		return UUID.fromString(json.readTree(res).get("id").asString());
	}

	@Test
	void healthIsPublicEverythingElseNeedsALogin() throws Exception {
		mvc.perform(get("/api/health")).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("ok"));
		mvc.perform(get("/api/profile")).andExpect(status().isUnauthorized());
		mvc.perform(get("/api/days/2026-11-10")).andExpect(status().isUnauthorized());
		mvc.perform(withJson(post("/api/meals"), meal("2026-11-10", 500, 30, 0))).andExpect(status().isUnauthorized());
	}

	@Test
	void corsAllowsTheWebAppOnly() throws Exception {
		mvc.perform(options("/api/profile").header("Origin", "http://localhost:5173").header("Access-Control-Request-Method", "GET"))
			.andExpect(status().isOk())
			.andExpect(header().string("Access-Control-Allow-Origin", "http://localhost:5173"));
		mvc.perform(options("/api/profile").header("Origin", "https://evil.example").header("Access-Control-Request-Method", "GET"))
			.andExpect(status().isForbidden());
	}

	@Test
	void aNewPersonHasNoProfileAndNoBuiltInStats() throws Exception {
		jdbc.sql("truncate profiles").update();
		mvc.perform(get("/api/profile").with(as(ALICE)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.profile").value(org.hamcrest.Matchers.nullValue()))
			.andExpect(jsonPath("$.targets").value(org.hamcrest.Matchers.nullValue()));
		mvc.perform(get("/api/days/2026-11-15").with(as(ALICE)))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.error").value("Finish setting up your profile first."));
		mvc.perform(get("/api/weeks/2026-11-09").with(as(ALICE))).andExpect(status().isBadRequest());
	}

	@Test
	void profileSavesRecomputesTargetsAndKeepsPeopleApart() throws Exception {
		jdbc.sql("truncate profiles").update();
		String body = """
				{"age":27,"sex":"m","heightIn":67,"weightLb":180,"activity":1.375,"goal":"lose",
				 "healthNotes":"  Seasonal allergies  ","displayName":"  Sam  "}""";
		mvc.perform(withJson(put("/api/profile"), body).with(as(ALICE))).andExpect(status().isOk());
		mvc.perform(get("/api/profile").with(as(ALICE)))
			.andExpect(jsonPath("$.profile.weightLb").value(180.0))
			.andExpect(jsonPath("$.profile.healthNotes").value("Seasonal allergies"))
			.andExpect(jsonPath("$.profile.displayName").value("Sam"))
			.andExpect(jsonPath("$.targets.protein").value(155));
		mvc.perform(get("/api/days/2026-11-15").with(as(ALICE))).andExpect(status().isOk());
		mvc.perform(get("/api/profile").with(as(OTHER)))
			.andExpect(jsonPath("$.profile").value(org.hamcrest.Matchers.nullValue()));
		mvc.perform(get("/api/days/2026-11-15").with(as(OTHER))).andExpect(status().isBadRequest());
	}

	@Test
	void typedGoalsAreSavedUsedForTheDayAndKeptApart() throws Exception {
		jdbc.sql("truncate profiles").update();
		String body = """
				{"age":27,"sex":"m","heightIn":67,"weightLb":180,"activity":1.375,"goal":"lose","healthNotes":"","displayName":"Sam",
				 "customKcal":2100,"customProtein":170,"customCarbs":null,"customFat":null}""";
		mvc.perform(withJson(put("/api/profile"), body).with(as(ALICE))).andExpect(status().isOk());
		mvc.perform(get("/api/profile").with(as(ALICE)))
			.andExpect(jsonPath("$.profile.customKcal").value(2100))
			.andExpect(jsonPath("$.profile.customCarbs").value(org.hamcrest.Matchers.nullValue()))
			.andExpect(jsonPath("$.targets.kcal").value(2100))
			.andExpect(jsonPath("$.targets.protein").value(170));
		mvc.perform(get("/api/days/2026-11-15").with(as(ALICE))).andExpect(jsonPath("$.targets.kcal").value(2100));
		mvc.perform(withJson(put("/api/profile"), body.replace("2100", "200")).with(as(ALICE))).andExpect(status().isBadRequest());
		mvc.perform(withJson(put("/api/profile"), body.replace("2100", "1600")).with(as(OTHER))).andExpect(status().isOk());
		mvc.perform(get("/api/profile").with(as(ALICE))).andExpect(jsonPath("$.targets.kcal").value(2100));
		mvc.perform(get("/api/profile").with(as(OTHER))).andExpect(jsonPath("$.targets.kcal").value(1600));
		mvc.perform(withJson(put("/api/profile"), body.replace("2100", "null")).with(as(ALICE))).andExpect(status().isOk());
		mvc.perform(get("/api/profile").with(as(ALICE))).andExpect(jsonPath("$.profile.customKcal").value(org.hamcrest.Matchers.nullValue()));
	}

	@Test
	void drinkAndSkinAnswersAreSavedNeverDrinkingUnder21AndKeptApart() throws Exception {
		jdbc.sql("truncate profiles").update();
		String body = """
				{"age":27,"sex":"m","heightIn":67,"weightLb":180,"activity":1.375,"goal":"lose","healthNotes":"","displayName":"Sam",
				 "drinksAlcohol":true,"tracksSkin":false}""";
		mvc.perform(withJson(put("/api/profile"), body.replace("true", "null").replace("false", "null")).with(as(ALICE)))
			.andExpect(status().isOk());
		mvc.perform(get("/api/profile").with(as(ALICE)))
			.andExpect(jsonPath("$.profile.drinksAlcohol").value(org.hamcrest.Matchers.nullValue()))
			.andExpect(jsonPath("$.profile.tracksSkin").value(org.hamcrest.Matchers.nullValue()));
		mvc.perform(withJson(put("/api/profile"), body).with(as(ALICE))).andExpect(status().isOk());
		mvc.perform(get("/api/profile").with(as(ALICE)))
			.andExpect(jsonPath("$.profile.drinksAlcohol").value(true))
			.andExpect(jsonPath("$.profile.tracksSkin").value(false));
		mvc.perform(withJson(put("/api/profile"), body.replace("\"age\":27", "\"age\":19").replace("false", "true")).with(as(OTHER)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.profile.drinksAlcohol").value(false));
		mvc.perform(get("/api/profile").with(as(OTHER)))
			.andExpect(jsonPath("$.profile.drinksAlcohol").value(false))
			.andExpect(jsonPath("$.profile.tracksSkin").value(true));
		mvc.perform(get("/api/profile").with(as(ALICE)))
			.andExpect(jsonPath("$.profile.drinksAlcohol").value(true))
			.andExpect(jsonPath("$.profile.tracksSkin").value(false));
	}

	@Test
	void profileNeedsARealName() throws Exception {
		String ok = """
				{"age":27,"sex":"m","heightIn":67,"weightLb":180,"activity":1.375,"goal":"lose","healthNotes":"","displayName":"Sam"}""";
		mvc.perform(withJson(put("/api/profile"), ok.replace("Sam", "   ")).with(as(ALICE)))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.fields.displayName").exists());
		mvc.perform(withJson(put("/api/profile"), ok.replace("Sam", "x".repeat(41))).with(as(ALICE)))
			.andExpect(status().isBadRequest());
		mvc.perform(withJson(put("/api/profile"), ok.replace(",\"displayName\":\"Sam\"", "")).with(as(ALICE)))
			.andExpect(status().isBadRequest());
	}

	@Test
	void profileRejectsNonsense() throws Exception {
		String negative = """
				{"age":27,"sex":"m","heightIn":67,"weightLb":-5,"activity":1.375,"goal":"lose","healthNotes":"","displayName":"Sam"}""";
		mvc.perform(withJson(put("/api/profile"), negative).with(as(ALICE)))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.fields.weightLb").exists());
		String badActivity = negative.replace("-5", "185").replace("1.375", "9");
		mvc.perform(withJson(put("/api/profile"), badActivity).with(as(ALICE))).andExpect(status().isBadRequest());
		String badGoal = negative.replace("-5", "185").replace("\"lose\"", "\"starve\"");
		mvc.perform(withJson(put("/api/profile"), badGoal).with(as(ALICE))).andExpect(status().isBadRequest());
	}

	@Test
	void logAMealAndSeeItOnTheDay() throws Exception {
		createMeal(ALICE, meal("2026-11-10", 520, 38, 0));
		createMeal(ALICE, meal("2026-11-10", 300, 2, 2));
		createMeal(ALICE, meal("2026-11-09", 999, 1, 0));
		mvc.perform(get("/api/days/2026-11-10").with(as(ALICE)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.meals", hasSize(2)))
			.andExpect(jsonPath("$.meals[0].items[0].name").value("Chicken salad"))
			.andExpect(jsonPath("$.totals.kcal").value(820.0))
			.andExpect(jsonPath("$.totals.alcoholStd").value(2.0))
			.andExpect(jsonPath("$.targets.kcal").value(1950));
	}

	@Test
	void mealInputIsValidated() throws Exception {
		mvc.perform(withJson(post("/api/meals"), meal("2026-11-10", -1, 10, 0)).with(as(ALICE)))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.fields.kcal").exists());
		mvc.perform(withJson(post("/api/meals"), meal("2026-11-10", 500, 10, 0).replace("\"Chicken salad\",\"rawText\"", "\"\",\"rawText\"")).with(as(ALICE)))
			.andExpect(status().isBadRequest());
		mvc.perform(withJson(post("/api/meals"), "{not json").with(as(ALICE))).andExpect(status().isBadRequest());
		mvc.perform(get("/api/days/not-a-date").with(as(ALICE)))
			.andExpect(status().isBadRequest())
			.andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString("Exception"))));
	}

	@Test
	void usersCannotSeeOrDeleteEachOthersMeals() throws Exception {
		UUID aliceMeal = createMeal(ALICE, meal("2026-11-10", 520, 38, 0));
		mvc.perform(get("/api/days/2026-11-10").with(as(OTHER))).andExpect(jsonPath("$.meals", hasSize(0)));
		mvc.perform(delete("/api/meals/" + aliceMeal).with(as(OTHER))).andExpect(status().isNotFound());
		mvc.perform(get("/api/days/2026-11-10").with(as(ALICE))).andExpect(jsonPath("$.meals", hasSize(1)));
		mvc.perform(delete("/api/meals/" + aliceMeal).with(as(ALICE))).andExpect(status().isNoContent());
		mvc.perform(get("/api/days/2026-11-10").with(as(ALICE))).andExpect(jsonPath("$.meals", hasSize(0)));
	}

	static final String EDIT = """
			{"eatenAt":"2026-11-10T08:00:00+05:30","label":"Oats with berries","kcal":410,"protein":18,"carbs":60,"fat":9,"alcoholStd":0}""";

	@Test
	void editAMealKeepsItsDayAndWhatWasTyped() throws Exception {
		UUID id = createMeal(ALICE, meal("2026-11-10", 520, 38, 1));
		mvc.perform(withJson(put("/api/meals/" + id), EDIT).with(as(ALICE)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.label").value("Oats with berries"))
			.andExpect(jsonPath("$.kcal").value(410.0))
			.andExpect(jsonPath("$.alcoholStd").value(0.0));
		mvc.perform(get("/api/days/2026-11-10").with(as(ALICE)))
			.andExpect(jsonPath("$.meals", hasSize(1)))
			.andExpect(jsonPath("$.meals[0].eatenAt").value(org.hamcrest.Matchers.startsWith("2026-11-10T02:30:00")))
			.andExpect(jsonPath("$.meals[0].rawText").value("chicken salad, 2 eggs"))
			.andExpect(jsonPath("$.totals.kcal").value(410.0))
			.andExpect(jsonPath("$.totals.alcoholStd").value(0.0));
	}

	@Test
	void mealEditsAreValidated() throws Exception {
		UUID id = createMeal(ALICE, meal("2026-11-10", 520, 38, 0));
		mvc.perform(withJson(put("/api/meals/" + id), EDIT.replace("\"kcal\":410", "\"kcal\":-1")).with(as(ALICE)))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.fields.kcal").exists());
		mvc.perform(withJson(put("/api/meals/" + id), EDIT.replace("Oats with berries", " ")).with(as(ALICE)))
			.andExpect(status().isBadRequest());
		mvc.perform(withJson(put("/api/meals/" + UUID.randomUUID()), EDIT).with(as(ALICE))).andExpect(status().isNotFound());
	}

	@Test
	void sugarIsOptionalAndOldMealsShowAsNotTracked() throws Exception {
		createMeal(ALICE, meal("2026-11-10", 300, 10, 0));
		mvc.perform(get("/api/days/2026-11-10").with(as(ALICE)))
			.andExpect(jsonPath("$.meals[0].sugar").doesNotExist())
			.andExpect(jsonPath("$.totals.sugar").doesNotExist());

		UUID oats = createMeal(ALICE, meal("2026-11-10", 350, 12, 0).replace("\"fat\":30", "\"fat\":30,\"sugar\":18.5"));
		createMeal(ALICE, meal("2026-11-11", 200, 5, 0).replace("\"fat\":30", "\"fat\":30,\"sugar\":0"));
		mvc.perform(get("/api/days/2026-11-10").with(as(ALICE)))
			.andExpect(jsonPath("$.totals.sugar").value(18.5));
		mvc.perform(get("/api/weeks/2026-11-09").with(as(ALICE)))
			.andExpect(jsonPath("$.days[0].sugar").doesNotExist())
			.andExpect(jsonPath("$.days[1].sugar").value(18.5))
			.andExpect(jsonPath("$.days[2].sugar").value(0.0))
			.andExpect(jsonPath("$.avgSugar").value(9.25));

		mvc.perform(withJson(put("/api/meals/" + oats), EDIT.replace("\"fat\":9", "\"fat\":9,\"sugar\":22")).with(as(ALICE)))
			.andExpect(jsonPath("$.sugar").value(22.0));
		mvc.perform(withJson(put("/api/meals/" + oats), EDIT.replace("\"fat\":9", "\"fat\":9,\"sugar\":-1")).with(as(ALICE)))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.fields.sugar").exists());
	}

	@Test
	void usersCannotEditEachOthersMeals() throws Exception {
		UUID aliceMeal = createMeal(ALICE, meal("2026-11-10", 520, 38, 0));
		mvc.perform(withJson(put("/api/meals/" + aliceMeal), EDIT).with(as(OTHER))).andExpect(status().isNotFound());
		mvc.perform(get("/api/days/2026-11-10").with(as(ALICE)))
			.andExpect(jsonPath("$.meals[0].label").value("Chicken salad"))
			.andExpect(jsonPath("$.meals[0].kcal").value(520.0));
		int changed = userDb.run(OTHER, j -> j.sql("update meals set kcal = 1").update());
		assertThat(changed).isZero();
	}

	@Test
	void rowLevelSecurityBacksUpTheUserFilter() throws Exception {
		createMeal(ALICE, meal("2026-11-10", 520, 38, 0));
		long seenByOther = userDb.run(OTHER, j -> j.sql("select count(*) from meals").query(Long.class).single());
		long seenByAlice = userDb.run(ALICE, j -> j.sql("select count(*) from meals").query(Long.class).single());
		assertThat(seenByOther).isZero();
		assertThat(seenByAlice).isEqualTo(1);
	}

	@Test
	void skinNotesWithTagsAndValidation() throws Exception {
		String note = """
				{"date":"2026-11-10","notedAt":"2026-11-10T21:00:00+05:30","severity":2,"text":"itchy elbows","tags":["Itchy","Poor sleep"]}""";
		String res = mvc.perform(withJson(post("/api/skin-notes"), note).with(as(ALICE)))
			.andExpect(status().isCreated())
			.andExpect(jsonPath("$.tags", hasSize(2)))
			.andReturn().getResponse().getContentAsString();
		mvc.perform(get("/api/days/2026-11-10").with(as(ALICE)))
			.andExpect(jsonPath("$.skinNotes", hasSize(1)))
			.andExpect(jsonPath("$.skinNotes[0].severity").value(2))
			.andExpect(jsonPath("$.skinNotes[0].tags[1]").value("Poor sleep"));

		String empty = """
				{"date":"2026-11-10","notedAt":"2026-11-10T21:00:00+05:30","severity":null,"text":"  ","tags":[]}""";
		mvc.perform(withJson(post("/api/skin-notes"), empty).with(as(ALICE))).andExpect(status().isBadRequest());
		mvc.perform(withJson(post("/api/skin-notes"), note.replace("\"severity\":2", "\"severity\":7")).with(as(ALICE)))
			.andExpect(status().isBadRequest());

		JsonNode created = json.readTree(res);
		String id = created.get("id").asString();
		mvc.perform(delete("/api/skin-notes/" + id).with(as(OTHER))).andExpect(status().isNotFound());
		mvc.perform(delete("/api/skin-notes/" + id).with(as(ALICE))).andExpect(status().isNoContent());
	}

	@Test
	void severityScoreFillsInTheOldFieldAndBack() throws Exception {
		String scoreOnly = """
				{"date":"2026-11-11","notedAt":"2026-11-11T21:00:00+05:30","score":4,"text":"","tags":[]}""";
		mvc.perform(withJson(post("/api/skin-notes"), scoreOnly).with(as(ALICE)))
			.andExpect(status().isCreated())
			.andExpect(jsonPath("$.score").value(4))
			.andExpect(jsonPath("$.severity").value(2));

		String severityOnly = """
				{"date":"2026-11-12","notedAt":"2026-11-12T21:00:00+05:30","severity":3,"text":"","tags":[]}""";
		mvc.perform(withJson(post("/api/skin-notes"), severityOnly).with(as(ALICE)))
			.andExpect(status().isCreated())
			.andExpect(jsonPath("$.severity").value(3))
			.andExpect(jsonPath("$.score").value(5));

		mvc.perform(withJson(post("/api/skin-notes"), severityOnly.replace("\"severity\":3", "\"score\":7")).with(as(ALICE)))
			.andExpect(status().isBadRequest());
	}

	@Test
	void weekShowsTheWorstScoreEachDayAndOnlyVsOwnNotes() throws Exception {
		mvc.perform(withJson(post("/api/skin-notes"), """
				{"date":"2026-11-16","notedAt":"2026-11-16T21:00:00+05:30","score":2,"text":"","tags":[]}""").with(as(ALICE)))
			.andExpect(status().isCreated());
		mvc.perform(withJson(post("/api/skin-notes"), """
				{"date":"2026-11-16","notedAt":"2026-11-16T22:00:00+05:30","score":4,"text":"","tags":[]}""").with(as(ALICE)))
			.andExpect(status().isCreated());
		mvc.perform(withJson(post("/api/skin-notes"), """
				{"date":"2026-11-16","notedAt":"2026-11-16T23:00:00+05:30","score":5,"text":"","tags":[]}""").with(as(OTHER)))
			.andExpect(status().isCreated());

		mvc.perform(get("/api/weeks/2026-11-10").with(as(ALICE)))
			.andExpect(jsonPath("$.days[6].date").value("2026-11-16"))
			.andExpect(jsonPath("$.days[6].maxScore").value(4))
			.andExpect(jsonPath("$.days[0].maxScore").doesNotExist());
	}

	@Test
	void weekTotalsAveragesAndDaysOnGoal() throws Exception {
		createMeal(ALICE, meal("2026-11-02", 1800, 150, 0));
		createMeal(ALICE, meal("2026-11-03", 2400, 100, 3));
		createMeal(ALICE, meal("2026-11-09", 999, 1, 0));
		mvc.perform(get("/api/weeks/2026-11-02").with(as(ALICE)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.days", hasSize(7)))
			.andExpect(jsonPath("$.days[0].kcal").value(1800.0))
			.andExpect(jsonPath("$.days[6].date").value("2026-11-08"))
			.andExpect(jsonPath("$.avgKcal").value(2100.0))
			.andExpect(jsonPath("$.avgProtein").value(125.0))
			.andExpect(jsonPath("$.daysOnGoal").value(1))
			.andExpect(jsonPath("$.totalAlcoholStd").value(3.0));
		mvc.perform(get("/api/weeks/2026-11-02").with(as(OTHER)))
			.andExpect(jsonPath("$.avgKcal").doesNotExist())
			.andExpect(jsonPath("$.daysOnGoal").value(0));
	}

}
