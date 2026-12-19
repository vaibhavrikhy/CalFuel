package dev.fuellog.coreapi.summary;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import dev.fuellog.coreapi.meals.Meal;
import dev.fuellog.coreapi.meals.MealRepository;
import dev.fuellog.coreapi.meals.MealRepository.DayTotals;
import dev.fuellog.coreapi.profile.ProfileRepository;
import dev.fuellog.coreapi.profile.Targets;
import dev.fuellog.coreapi.skin.SkinNote;
import dev.fuellog.coreapi.skin.SkinNoteRepository;
import dev.fuellog.coreapi.water.WaterEntry;
import dev.fuellog.coreapi.water.WaterRepository;
import dev.fuellog.coreapi.water.WaterSettings;
import dev.fuellog.coreapi.web.CurrentUser;

@RestController
@RequestMapping("/api")
public class SummaryController {

	public record Totals(double kcal, double protein, double carbs, double fat, Double sugar, double alcoholStd, double waterMl) {
	}

	public record DayResponse(LocalDate date, List<Meal> meals, List<SkinNote> skinNotes, List<WaterEntry> water, Totals totals,
			Targets targets, WaterSettings waterSettings) {
	}

	public record WeekDay(LocalDate date, double kcal, double protein, Double sugar, double alcoholStd, double drinkingKcal,
			Integer maxScore) {
	}

	public record WeekResponse(LocalDate start, List<WeekDay> days, Double avgKcal, Double avgProtein, Double avgSugar, int daysOnGoal,
			double totalAlcoholStd, double totalDrinkingKcal, Targets targets) {
	}

	private final MealRepository meals;
	private final SkinNoteRepository skin;
	private final ProfileRepository profiles;
	private final WaterRepository water;

	public SummaryController(MealRepository meals, SkinNoteRepository skin, ProfileRepository profiles,
			WaterRepository water) {
		this.meals = meals;
		this.skin = skin;
		this.profiles = profiles;
		this.water = water;
	}

	@GetMapping("/days/{date}")
	DayResponse day(@AuthenticationPrincipal Jwt jwt, @PathVariable LocalDate date) {
		UUID userId = CurrentUser.id(jwt);
		List<Meal> list = meals.onDay(userId, date);
		List<WaterEntry> drunk = water.onDay(userId, date);
		Totals totals = new Totals(sum(list, Meal::kcal), sum(list, Meal::protein), sum(list, Meal::carbs),
				sum(list, Meal::fat), sugarOf(list), sum(list, Meal::alcoholStd),
				drunk.stream().mapToDouble(WaterEntry::ml).sum());
		return new DayResponse(date, list, skin.onDay(userId, date), drunk, totals, targetsFor(userId),
				water.settings(userId));
	}

	@GetMapping("/weeks/{start}")
	WeekResponse week(@AuthenticationPrincipal Jwt jwt, @PathVariable LocalDate start) {
		UUID userId = CurrentUser.id(jwt);
		Targets t = targetsFor(userId);
		Map<LocalDate, DayTotals> byDay = meals.totalsBetween(userId, start, start.plusDays(6))
			.stream()
			.collect(Collectors.toMap(DayTotals::date, Function.identity()));
		Map<LocalDate, Integer> maxScoreByDay = skin.maxScoresBetween(userId, start, start.plusDays(6))
			.stream()
			.collect(Collectors.toMap(SkinNoteRepository.DayMax::date, SkinNoteRepository.DayMax::maxScore));

		List<WeekDay> days = new ArrayList<>();
		for (int i = 0; i < 7; i++) {
			LocalDate d = start.plusDays(i);
			DayTotals dt = byDay.get(d);
			Integer maxScore = maxScoreByDay.get(d);
			days.add(dt == null ? new WeekDay(d, 0, 0, null, 0, 0, maxScore)
					: new WeekDay(d, dt.kcal(), dt.protein(), dt.sugar(), dt.alcoholStd(), dt.drinkingKcal(), maxScore));
		}
		List<WeekDay> logged = days.stream().filter(d -> d.kcal() > 0).toList();
		Double avgKcal = logged.isEmpty() ? null : logged.stream().mapToDouble(WeekDay::kcal).average().orElse(0);
		Double avgProtein = logged.isEmpty() ? null : logged.stream().mapToDouble(WeekDay::protein).average().orElse(0);
		List<Double> sugarDays = days.stream().map(WeekDay::sugar).filter(java.util.Objects::nonNull).toList();
		Double avgSugar = sugarDays.isEmpty() ? null : sugarDays.stream().mapToDouble(Double::doubleValue).average().orElse(0);
		int onGoal = (int) logged.stream().filter(d -> d.kcal() <= t.kcal() * 1.05).count();
		double alcohol = days.stream().mapToDouble(WeekDay::alcoholStd).sum();
		double drinkingKcal = days.stream().mapToDouble(WeekDay::drinkingKcal).sum();
		return new WeekResponse(start, days, avgKcal, avgProtein, avgSugar, onGoal, alcohol, drinkingKcal, t);
	}

	private Targets targetsFor(UUID userId) {
		return Targets.of(profiles.require(userId));
	}

	private static Double sugarOf(List<Meal> list) {
		List<Double> known = list.stream().map(Meal::sugar).filter(java.util.Objects::nonNull).toList();
		return known.isEmpty() ? null : known.stream().mapToDouble(Double::doubleValue).sum();
	}

	private static double sum(List<Meal> list, java.util.function.ToDoubleFunction<Meal> f) {
		return list.stream().mapToDouble(f).sum();
	}

}
