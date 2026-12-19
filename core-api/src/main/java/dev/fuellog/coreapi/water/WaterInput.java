package dev.fuellog.coreapi.water;

import java.time.LocalDate;
import java.time.OffsetDateTime;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

public record WaterInput(@NotNull LocalDate date, @NotNull OffsetDateTime loggedAt,
		@NotNull @Positive @DecimalMax("5000") Double ml) {
}
