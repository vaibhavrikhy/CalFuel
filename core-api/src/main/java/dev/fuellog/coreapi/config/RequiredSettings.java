package dev.fuellog.coreapi.config;

import java.util.List;

import org.springframework.boot.context.event.ApplicationEnvironmentPreparedEvent;
import org.springframework.context.ApplicationListener;

public class RequiredSettings implements ApplicationListener<ApplicationEnvironmentPreparedEvent> {

	static final List<String> NAMES = List.of("DATABASE_URL", "DATABASE_USER", "DATABASE_PASSWORD", "SUPABASE_URL");

	@Override
	public void onApplicationEvent(ApplicationEnvironmentPreparedEvent event) {
		List<String> missing = NAMES.stream().filter(n -> {
			String v = event.getEnvironment().getProperty(n);
			return v == null || v.isBlank();
		}).toList();
		if (!missing.isEmpty()) {
			throw new IllegalStateException("Missing settings: " + String.join(", ", missing)
					+ ". Set them in the environment.");
		}
	}

}
