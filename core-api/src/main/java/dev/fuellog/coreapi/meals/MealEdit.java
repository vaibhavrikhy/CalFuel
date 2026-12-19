package dev.fuellog.coreapi.meals;

import java.time.OffsetDateTime;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

public record MealEdit(
		@NotNull OffsetDateTime eatenAt,
		@NotBlank @Size(max = 200) String label,
		@NotNull @PositiveOrZero @Max(10000) Double kcal,
		@NotNull @PositiveOrZero @Max(1000) Double protein,
		@NotNull @PositiveOrZero @Max(2000) Double carbs,
		@NotNull @PositiveOrZero @Max(1000) Double fat,
		@PositiveOrZero @Max(1000) Double sugar,
		@PositiveOrZero @Max(50) Double alcoholStd) {
}
