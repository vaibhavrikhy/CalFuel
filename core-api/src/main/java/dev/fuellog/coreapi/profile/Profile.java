package dev.fuellog.coreapi.profile;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record Profile(
		@NotNull @Min(13) @Max(100) Integer age,
		@NotNull @Pattern(regexp = "m|f") String sex,
		@NotNull @Min(48) @Max(90) Integer heightIn,
		@NotNull @Min(70) @Max(600) Double weightLb,
		@NotNull Double activity,
		@NotNull @Pattern(regexp = "lose|lose_slow|maintain|gain") String goal,
		@NotNull @Size(max = 2000) String healthNotes,
		@NotBlank @Size(max = 40) String displayName,
		@Min(800) @Max(6000) Integer customKcal,
		@Min(0) @Max(600) Integer customProtein,
		@Min(0) @Max(1000) Integer customCarbs,
		@Min(0) @Max(400) Integer customFat,
		Boolean drinksAlcohol,
		Boolean tracksSkin) {

	public static final int DRINKING_AGE = 21;

	public static final java.util.List<Double> ACTIVITY_LEVELS = java.util.List.of(1.2, 1.375, 1.55, 1.725);

}
