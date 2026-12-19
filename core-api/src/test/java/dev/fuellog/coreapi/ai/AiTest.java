package dev.fuellog.coreapi.ai;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.asyncDispatch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.io.IOException;
import java.util.UUID;

import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockMultipartHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import dev.fuellog.coreapi.TestcontainersConfig;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(TestcontainersConfig.class)
class AiTest {

	static final UUID ALICE = UUID.fromString("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
	static final AiServiceStub stub;

	static {
		try {
			stub = new AiServiceStub();
		}
		catch (IOException e) {
			throw new IllegalStateException(e);
		}
	}

	@DynamicPropertySource
	static void aiService(DynamicPropertyRegistry r) {
		r.add("app.ai-service-url", stub::url);
		r.add("app.ai-service-token", () -> AiServiceStub.TOKEN);
	}

	@AfterAll
	static void stop() {
		stub.replies.clear();
	}

	@Autowired MockMvc mvc;
	@Autowired JdbcClient jdbc;

	static final byte[] JPEG = { (byte) 0xff, (byte) 0xd8, (byte) 0xff, (byte) 0xe0, 1, 2, 3 };
	static final String ESTIMATE = """
			{"isFood":true,"label":"Chicken salad and eggs","items":[{"name":"Chicken salad","kcal":320,"p":18,"c":8,"f":24},
			{"name":"2 eggs","kcal":140,"p":12,"c":1,"f":10}],"kcal":460,"protein":30,"carbs":9,"fat":34,"alcoholStd":0,
			"assumptions":"1 tsp oil","note":"Good protein.","provider":"fake"}""";

	static RequestPostProcessor asV() {
		return jwt().jwt(j -> j.subject(ALICE.toString()));
	}

	MockMultipartHttpServletRequestBuilder estimate(String text) {
		MockMultipartHttpServletRequestBuilder b = multipart("/api/meals/estimate");
		b.param("text", text).param("date", "2026-11-15").param("eatenAt", "2026-11-15T13:00:00+05:30");
		return b;
	}

	@BeforeEach
	void clean() throws Exception {
		jdbc.sql("truncate meals, skin_notes, profiles, water_logs, water_settings").update();
		stub.lastBody.clear();
		stub.lastAuth.clear();
		mvc.perform(put("/api/profile").with(asV()).contentType(MediaType.APPLICATION_JSON).content("""
				{"age":27,"sex":"m","heightIn":67,"weightLb":185,"activity":1.375,"goal":"lose",
				 "healthNotes":"Seasonal allergies. Takes a daily multivitamin.","displayName":"Sam"}""")).andExpect(status().isOk());
	}

	@Test
	void estimateSavesTheMealAndSendsTheToken() throws Exception {
		stub.reply("/estimate", 200, ESTIMATE);
		mvc.perform(estimate("chicken salad, 2 eggs").file(new MockMultipartFile("photos", "p.jpg", "image/jpeg", JPEG)).with(asV()))
			.andExpect(status().isCreated())
			.andExpect(jsonPath("$.label").value("Chicken salad and eggs"))
			.andExpect(jsonPath("$.kcal").value(460.0))
			.andExpect(jsonPath("$.items", hasSize(2)));
		mvc.perform(get("/api/days/2026-11-15").with(asV())).andExpect(jsonPath("$.meals", hasSize(1)));
		assertThat(jdbc.sql("select model from meals").query(String.class).single()).isEqualTo("fake");

		assertThat(stub.lastAuth.get("/estimate")).isEqualTo("Bearer " + AiServiceStub.TOKEN);
		String sent = stub.lastBody.get("/estimate");
		assertThat(sent).contains("chicken salad, 2 eggs").contains("\"kcal\":1950");
		assertThat(sent).doesNotContain("multivitamin");
		assertThat(sent).contains("name=\"photos\"").contains("image/jpeg");
	}

	@Test
	void sugarFromTheEstimateIsSavedAndNoSugarStaysUnknown() throws Exception {
		stub.reply("/estimate", 200, ESTIMATE.replace("\"fat\":34,", "\"fat\":34,\"sugar\":12.5,"));
		mvc.perform(estimate("oats and coffee with 2 tsp sugar").with(asV()))
			.andExpect(status().isCreated())
			.andExpect(jsonPath("$.sugar").value(12.5));
		stub.reply("/estimate", 200, ESTIMATE);
		mvc.perform(estimate("eggs").with(asV()))
			.andExpect(status().isCreated())
			.andExpect(jsonPath("$.sugar").doesNotExist());
		mvc.perform(get("/api/days/2026-11-15").with(asV())).andExpect(jsonPath("$.totals.sugar").value(12.5));
	}

	@Test
	void notFoodIsRefusedAndNothingIsSaved() throws Exception {
		stub.reply("/estimate", 200, """
				{"isFood":false,"label":"","items":[],"kcal":0,"protein":0,"carbs":0,"fat":0,"alcoholStd":0,
				 "assumptions":"","note":"That doesn't look like food.","provider":"fake"}""");
		mvc.perform(estimate("my cat").with(asV()))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.error").value("That doesn't look like food."));
		assertThat(jdbc.sql("select count(*) from meals").query(Long.class).single()).isZero();
	}

	@Test
	void aiErrorsReachTheAppAsClearMessages() throws Exception {
		stub.reply("/estimate", 429, "{\"error\":\"The free AI limit was reached. Wait a minute and try again.\"}");
		mvc.perform(estimate("soup").with(asV()))
			.andExpect(status().isTooManyRequests())
			.andExpect(jsonPath("$.error").value("The free AI limit was reached. Wait a minute and try again."));
		stub.reply("/estimate", 401, "{\"error\":\"Unauthorized\"}");
		mvc.perform(estimate("soup").with(asV()))
			.andExpect(status().isBadGateway())
			.andExpect(jsonPath("$.error").value(org.hamcrest.Matchers.not("Unauthorized")));
	}

	@Test
	void photosAndTextAreChecked() throws Exception {
		stub.reply("/estimate", 200, ESTIMATE);
		MockMultipartHttpServletRequestBuilder five = estimate("soup");
		for (int i = 0; i < 5; i++) {
			five.file(new MockMultipartFile("photos", "p" + i + ".jpg", "image/jpeg", JPEG));
		}
		mvc.perform(five.with(asV())).andExpect(status().isBadRequest());
		mvc.perform(estimate("soup").file(new MockMultipartFile("photos", "p.gif", "image/gif", JPEG)).with(asV()))
			.andExpect(status().isBadRequest());
		mvc.perform(estimate("  ").with(asV()))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.error").value("Describe the meal or add a photo."));
		mvc.perform(estimate("soup")).andExpect(status().isUnauthorized());
		assertThat(stub.lastBody).doesNotContainKey("/estimate");
	}

	@Test
	void coachStreamsThroughWithVsContext() throws Exception {
		stub.reply("/estimate", 200, ESTIMATE);
		mvc.perform(estimate("chicken salad").with(asV())).andExpect(status().isCreated());
		stub.replySse("/coach", "data: {\"text\": \"You're \"}\n\ndata: {\"text\": \"on track.\"}\n\nevent: done\ndata: {}\n\n");
		MvcResult started = mvc.perform(post("/api/coach").with(asV()).contentType(MediaType.APPLICATION_JSON).content("""
				{"question":"How am I doing today?","history":[{"role":"assistant","content":"Hi ALICE!"}],
				 "today":"2026-11-15","now":"2026-11-15T19:00:00+05:30"}"""))
			.andExpect(request().asyncStarted())
			.andReturn();
		mvc.perform(asyncDispatch(started))
			.andExpect(status().isOk())
			.andExpect(content().string(org.hamcrest.Matchers.containsString("on track.")))
			.andExpect(content().string(org.hamcrest.Matchers.containsString("event: done")));
		String sent = stub.lastBody.get("/coach");
		assertThat(sent).contains("multivitamin").contains("Chicken salad and eggs").contains("How am I doing today?");
	}

	@Test
	void flareAnalysisPassesMealsAndSkinNotes() throws Exception {
		mvc.perform(post("/api/skin-notes").with(asV()).contentType(MediaType.APPLICATION_JSON).content("""
				{"date":"2026-11-15","notedAt":"2026-11-15T09:00:00+05:30","severity":2,"text":"elbows","tags":["Itchy"]}"""))
			.andExpect(status().isCreated());
		stub.reply("/flare-analysis", 200, """
				{"enoughData":false,"flareCount":1,"calmCount":0,"suspects":[],"summary":"Not enough data yet."}""");
		mvc.perform(post("/api/flare-analysis").with(asV()).contentType(MediaType.APPLICATION_JSON).content("{\"today\":\"2026-11-15\"}"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.enoughData").value(false))
			.andExpect(jsonPath("$.summary").value("Not enough data yet."));
		assertThat(stub.lastBody.get("/flare-analysis")).contains("\"severity\":2").contains("Itchy");
	}

	@Test
	void frequentMealsComeFromVsOwnLog() throws Exception {
		stub.reply("/estimate", 200, ESTIMATE);
		mvc.perform(estimate("chicken salad, 2 eggs").with(asV()));
		mvc.perform(estimate("Chicken salad, 2 eggs").with(asV()));
		mvc.perform(estimate("burrito bowl").with(asV()));
		mvc.perform(get("/api/meals/frequent").with(asV()))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$", hasSize(2)))
			.andExpect(jsonPath("$[0].count").value(2));
	}

}
