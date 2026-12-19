package dev.fuellog.coreapi.meals;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public record Meal(
		UUID id,
		LocalDate date,
		OffsetDateTime eatenAt,
		String label,
		String rawText,
		List<MealItem> items,
		double kcal,
		double protein,
		double carbs,
		double fat,
		Double sugar,
		double alcoholStd,
		String assumptions,
		String note,
		String photoPath) {
}
