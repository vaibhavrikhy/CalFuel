package dev.fuellog.coreapi;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Bean;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;
import org.testcontainers.utility.MountableFile;

@TestConfiguration(proxyBeanMethods = false)
public class TestcontainersConfig {

	@Bean
	@ServiceConnection
	PostgreSQLContainer postgresContainer() {
		return new PostgreSQLContainer(DockerImageName.parse("postgres:17-alpine"))
			.withCopyFileToContainer(MountableFile.forClasspathResource("01-supabase-stubs.sql"), "/docker-entrypoint-initdb.d/01-stubs.sql")
			.withCopyFileToContainer(MountableFile.forHostPath("../schema.sql"), "/docker-entrypoint-initdb.d/02-schema.sql")
			.withCopyFileToContainer(MountableFile.forClasspathResource("03-supabase-grants.sql"), "/docker-entrypoint-initdb.d/03-grants.sql");
	}

}
