package dev.fuellog.coreapi.skin;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record SkinNoteInput(
		@NotNull LocalDate date,
		@NotNull OffsetDateTime notedAt,
		@Min(0) @Max(3) Integer severity,
		@Min(0) @Max(5) Integer score,
		@Size(max = 2000) String text,
		@Size(max = 20) List<@NotBlank @Size(max = 50) String> tags) {

	public Integer severityOrFromScore() {
		if (severity != null) {
			return severity;
		}
		return score == null ? null : SkinNote.severityFromScore(score);
	}

	public Integer scoreOrFromSeverity() {
		if (score != null) {
			return score;
		}
		return severity == null ? null : SkinNote.scoreFromSeverity(severity);
	}

}
