package dev.fuellog.coreapi;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

import dev.fuellog.coreapi.config.RequiredSettings;

@SpringBootApplication
public class CoreApiApplication {

	public static void main(String[] args) {
		SpringApplication app = new SpringApplication(CoreApiApplication.class);
		app.addListeners(new RequiredSettings());
		app.run(args);
	}

}
