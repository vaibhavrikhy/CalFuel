package dev.fuellog.coreapi.db;

import java.util.UUID;
import java.util.function.Function;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

@Component
public class UserDb {

	private final JdbcClient jdbc;
	private final TransactionTemplate tx;

	public UserDb(JdbcClient jdbc, TransactionTemplate tx) {
		this.jdbc = jdbc;
		this.tx = tx;
	}

	public <T> T run(UUID userId, Function<JdbcClient, T> work) {
		return tx.execute(status -> {
			String claims = "{\"sub\":\"" + userId + "\",\"role\":\"authenticated\"}";
			jdbc.sql("""
					select set_config('request.jwt.claims', :claims, true),
					       set_config('request.jwt.claim.sub', :sub, true),
					       set_config('role', 'authenticated', true)
					""")
				.param("claims", claims)
				.param("sub", userId.toString())
				.query((rs, n) -> 1)
				.list();
			return work.apply(jdbc);
		});
	}

}
