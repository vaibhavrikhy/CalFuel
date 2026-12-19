package dev.fuellog.coreapi.skin;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public record SkinNote(UUID id, LocalDate date, OffsetDateTime notedAt, Integer severity, Integer score, String text,
		List<String> tags) {

	public static int scoreFromSeverity(int severity) {
		return switch (severity) {
			case 0 -> 0;
			case 1 -> 1;
			case 2 -> 3;
			default -> 5;
		};
	}

	public static int severityFromScore(int score) {
		if (score <= 0) {
			return 0;
		}
		if (score <= 2) {
			return 1;
		}
		if (score <= 4) {
			return 2;
		}
		return 3;
	}

}
