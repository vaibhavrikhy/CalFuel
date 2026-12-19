package dev.fuellog.coreapi.ai;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import com.sun.net.httpserver.HttpServer;

final class AiServiceStub {

	record Reply(int status, String contentType, String body) {
	}

	static final String TOKEN = "test-ai-service-token-0123456789abcdef";

	private final HttpServer server;
	final Map<String, Reply> replies = new ConcurrentHashMap<>();
	final Map<String, String> lastBody = new ConcurrentHashMap<>();
	final Map<String, String> lastAuth = new ConcurrentHashMap<>();

	AiServiceStub() throws IOException {
		server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
		for (String path : new String[] { "/estimate", "/coach", "/flare-analysis" }) {
			server.createContext(path, exchange -> {
				lastAuth.put(path, String.valueOf(exchange.getRequestHeaders().getFirst("Authorization")));
				lastBody.put(path, new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.ISO_8859_1));
				Reply r = replies.getOrDefault(path, new Reply(500, "application/json", "{\"error\":\"no reply set\"}"));
				byte[] bytes = r.body().getBytes(StandardCharsets.UTF_8);
				exchange.getResponseHeaders().add("Content-Type", r.contentType());
				exchange.sendResponseHeaders(r.status(), bytes.length);
				try (OutputStream out = exchange.getResponseBody()) {
					out.write(bytes);
				}
			});
		}
		server.start();
	}

	String url() {
		return "http://127.0.0.1:" + server.getAddress().getPort();
	}

	void reply(String path, int status, String body) {
		replies.put(path, new Reply(status, "application/json", body));
	}

	void replySse(String path, String body) {
		replies.put(path, new Reply(200, "text/event-stream", body));
	}

}
