package dev.fuellog.coreapi.profile;

public record Targets(int kcal, int protein, int carbs, int fat, int tdee) {

	public static Targets of(Profile p) {
		double kg = p.weightLb() * 0.4536;
		double cm = p.heightIn() * 2.54;
		double bmr = 10 * kg + 6.25 * cm - 5 * p.age() + ("m".equals(p.sex()) ? 5 : -161);
		double tdee = bmr * p.activity();
		int delta = switch (p.goal()) {
			case "lose" -> -500;
			case "lose_slow" -> -250;
			case "gain" -> 250;
			default -> 0;
		};
		double proteinPerLb = switch (p.goal()) {
			case "maintain" -> 0.8;
			case "gain" -> 0.9;
			default -> 0.85;
		};
		int floor = "m".equals(p.sex()) ? 1500 : 1200;
		int kcal = p.customKcal() != null ? p.customKcal() : Math.max(floor, (int) jsRound((tdee + delta) / 50) * 50);
		int protein = p.customProtein() != null ? p.customProtein() : (int) Math.ceil(p.weightLb() * proteinPerLb / 5) * 5;
		int fat = p.customFat() != null ? p.customFat() : (int) jsRound(kcal * 0.3 / 9);
		int carbs = p.customCarbs() != null ? p.customCarbs() : Math.max(0, (int) jsRound((kcal - protein * 4 - fat * 9) / 4.0));
		return new Targets(kcal, protein, carbs, fat, (int) jsRound(tdee));
	}

	private static long jsRound(double x) {
		return (long) Math.floor(x + 0.5);
	}

}
