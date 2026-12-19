package dev.fuellog.coreapi.ai;

import org.springframework.http.HttpStatus;

public class AiException extends RuntimeException {

	private final HttpStatus status;

	public AiException(HttpStatus status, String message) {
		super(message);
		this.status = status;
	}

	public HttpStatus status() {
		return status;
	}

	static AiException notSetUp() {
		return new AiException(HttpStatus.SERVICE_UNAVAILABLE, "The AI isn't set up yet. You can still enter the numbers by hand.");
	}

	static AiException unreachable() {
		return new AiException(HttpStatus.SERVICE_UNAVAILABLE, "The AI service isn't running. You can still enter the numbers by hand.");
	}

}
