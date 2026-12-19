package dev.fuellog.coreapi.ai;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.nio.charset.StandardCharsets;
import java.time.OffsetDateTime;
import java.util.List;

import org.junit.jupiter.api.Test;

import com.sun.net.httpserver.HttpServer;

import dev.fuellog.coreapi.ai.AiPayloads.CoachRequest;
import tools.jackson.databind.json.JsonMapper;

class CoachStreamErrorsTest {

	static final CoachRequest REQ = new CoachRequest("hi", List.of(), null, OffsetDateTime.now(), List.of(), List.of(),
			List.of(), List.of());

	static String stream(String url) {
		ByteArrayOutputStream out = new ByteArrayOutputStream();
		new AiClient(url, AiServiceStub.TOKEN, JsonMapper.builder().build()).streamCoach(REQ, out);
		return out.toString(StandardCharsets.UTF_8);
	}

	@Test
	void aiServiceDownSaysSo() throws IOException {
		int port;
		try (ServerSocket s = new ServerSocket(0)) {
			port = s.getLocalPort();
		}
		assertThat(stream("http://127.0.0.1:" + port)).contains("event: error").contains("isn't running");
	}

	@Test
	void streamBreakingMidAnswerIsNotCalledDown() throws IOException {
		HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
		server.createContext("/coach", exchange -> {
			exchange.getRequestBody().readAllBytes();
			exchange.getResponseHeaders().add("Content-Type", "text/event-stream");
			exchange.sendResponseHeaders(200, 1000);
			OutputStream out = exchange.getResponseBody();
			out.write("data: {\"text\": \"You\"}\n\n".getBytes(StandardCharsets.UTF_8));
			out.flush();
			exchange.close();
		});
		server.start();
		try {
			String got = stream("http://127.0.0.1:" + server.getAddress().getPort());
			assertThat(got).contains(AiClient.COACH_SLOW).doesNotContain("isn't running");
		}
		finally {
			server.stop(0);
		}
	}

	@Test
	void aiServiceErrorGetsCoachWording() throws IOException {
		AiServiceStub stub = new AiServiceStub();
		stub.reply("/coach", 502, "{\"error\":\"Couldn't get an answer from the AI right now. Try again, or enter the numbers by hand.\"}");
		assertThat(stream(stub.url())).contains(AiClient.COACH_FAILED).doesNotContain("numbers by hand");
		stub.reply("/coach", 429, "{\"error\":\"The free AI limit was reached. Wait a minute and try again.\"}");
		assertThat(stream(stub.url())).contains("Wait a minute");
	}

}
