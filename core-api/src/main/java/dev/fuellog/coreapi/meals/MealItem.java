package dev.fuellog.coreapi.meals;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

public record MealItem(
		@NotBlank @Size(max = 200) String name,
		@NotNull @PositiveOrZero @Max(10000) Double kcal) {
}
