package dev.fuellog.coreapi.water;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record WaterSettings(
		@Min(250) @Max(10000) Integer targetMl,
		@NotNull @Pattern(regexp = "ml|oz") String unit,
		boolean remind,
		@Min(0) @Max(23) int remindFrom,
		@Min(1) @Max(24) int remindTo,
		@Min(30) @Max(480) int remindEveryMin,
		@NotBlank @Size(max = 64) String timeZone) {

	public static final WaterSettings DEFAULT = new WaterSettings(null, "ml", false, 9, 21, 120, "UTC");

	@AssertTrue(message = "must end after it starts")
	boolean isRemindTo() {
		return remindTo > remindFrom;
	}

	@AssertTrue(message = "isn't a time zone")
	boolean isTimeZone() {
		try {
			java.time.ZoneId.of(timeZone);
			return true;
		}
		catch (RuntimeException e) {
			return false;
		}
	}

}
