package dev.fuellog.coreapi.ai;

import java.time.OffsetDateTime;
import java.util.List;

public final class AiPayloads {

	private AiPayloads() {
	}

	public record AiTargets(int kcal, int protein, int carbs, int fat) {
	}

	public record AiProfile(int age, String sex, int heightIn, double weightLb, String goal, String healthNotes,
			AiTargets targets) {
	}

	public record LoggedMeal(OffsetDateTime at, String label, double kcal, double protein, double alcoholStd,
			List<String> items) {
	}

	public record SkinEntry(OffsetDateTime at, Integer severity, Integer score, String text, List<String> tags) {
	}

	public record DayTotal(String date, double kcal, double protein, double alcoholStd) {
	}

	public record ChatTurn(String role, String content) {
	}

	public record EstimateRequest(String text, AiProfile profile, List<LoggedMeal> todaySoFar) {
	}

	public record CoachRequest(String question, List<ChatTurn> history, AiProfile profile, OffsetDateTime now,
			List<LoggedMeal> today, List<DayTotal> week, List<LoggedMeal> meals30, List<SkinEntry> skin30) {
	}

	public record FlareRequest(List<LoggedMeal> meals, List<SkinEntry> skin, boolean explain) {
	}

	public record EstimateItem(String name, double kcal, double p, double c, double f, Double s) {
	}

	public record MealEstimate(boolean isFood, String label, List<EstimateItem> items, double kcal, double protein,
			double carbs, double fat, Double sugar, double alcoholStd, String assumptions, String note, String provider) {
	}

	public record Suspect(String factor, String kind, int flaresWith, double flareRate, double calmRate, double lift,
			String confidence) {
	}

	public record FlareAnalysis(boolean enoughData, int flareCount, int calmCount, List<Suspect> suspects, String summary) {
	}

}
