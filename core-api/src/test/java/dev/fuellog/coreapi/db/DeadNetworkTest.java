package dev.fuellog.coreapi.db;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URI;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;

import com.zaxxer.hikari.HikariConfig;
import com.zaxxer.hikari.HikariDataSource;

import dev.fuellog.coreapi.TestcontainersConfig;

@SpringBootTest
@ActiveProfiles("test")
@Import(TestcontainersConfig.class)
class DeadNetworkTest {

	@Autowired HikariDataSource appPool;

	@Test
	void poolRecoversAfterTheNetworkGoesQuietAndComesBack() throws Exception {
		URI db = URI.create(appPool.getJdbcUrl().substring("jdbc:".length()));
		try (QuietableProxy proxy = new QuietableProxy(db.getHost(), db.getPort())) {
			HikariConfig cfg = new HikariConfig();
			appPool.copyStateTo(cfg);
			cfg.setJdbcUrl("jdbc:postgresql://127.0.0.1:" + proxy.port() + db.getPath());
			cfg.setPoolName("dead-network-test");
			try (HikariDataSource pool = new HikariDataSource(cfg)) {
				assertThat(selectOne(pool)).isTrue();

				proxy.goQuiet();
				Thread.sleep(1000);
				ExecutorService ex = Executors.newSingleThreadExecutor();
				Future<Boolean> during = ex.submit(() -> selectOne(pool));
				assertThat(during.get(cfg.getConnectionTimeout() + 10_000, TimeUnit.MILLISECONDS)).isFalse();
				ex.shutdownNow();

				proxy.wakeUp();
				long deadline = System.nanoTime() + Duration.ofSeconds(60).toNanos();
				boolean back = false;
				while (!back && System.nanoTime() < deadline) {
					back = selectOne(pool);
				}
				assertThat(back).as("the pool answers again after the network comes back").isTrue();
			}
		}
	}

	private static boolean selectOne(HikariDataSource pool) {
		try (Connection c = pool.getConnection(); ResultSet rs = c.createStatement().executeQuery("select 1")) {
			return rs.next();
		}
		catch (SQLException e) {
			return false;
		}
	}

	static final class QuietableProxy implements AutoCloseable {

		private final ServerSocket server = new ServerSocket(0, 50, InetAddress.getLoopbackAddress());
		private final List<Socket> open = new CopyOnWriteArrayList<>();
		private final ExecutorService threads = Executors.newCachedThreadPool(r -> {
			Thread t = new Thread(r, "quiet-proxy");
			t.setDaemon(true);
			return t;
		});
		private volatile int epoch;
		private volatile boolean quiet;

		QuietableProxy(String host, int port) throws IOException {
			threads.submit(() -> {
				while (!server.isClosed()) {
					try {
						Socket client = server.accept();
						open.add(client);
						if (quiet) {
							continue;
						}
						Socket upstream = new Socket(host, port);
						open.add(upstream);
						int born = epoch;
						threads.submit(() -> pipe(client, upstream, born));
						threads.submit(() -> pipe(upstream, client, born));
					}
					catch (IOException e) {
						return;
					}
				}
			});
		}

		int port() {
			return server.getLocalPort();
		}

		void goQuiet() {
			epoch++;
			quiet = true;
		}

		void wakeUp() {
			quiet = false;
		}

		private void pipe(Socket from, Socket to, int born) {
			try (InputStream in = from.getInputStream(); OutputStream out = to.getOutputStream()) {
				byte[] buf = new byte[8192];
				int n;
				while ((n = in.read(buf)) >= 0) {
					if (born != epoch) {
						continue;
					}
					out.write(buf, 0, n);
					out.flush();
				}
			}
			catch (IOException e) {
			}
		}

		@Override
		public void close() throws IOException {
			server.close();
			for (Socket s : open) {
				s.close();
			}
			threads.shutdownNow();
		}

	}

}
