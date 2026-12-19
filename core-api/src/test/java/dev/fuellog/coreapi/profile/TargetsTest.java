package dev.fuellog.coreapi.profile;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class TargetsTest {

	@Test
	void matchesTheDocumentedExampleAndTheWebApp() {
		assertThat(Targets.of(new Profile(27, "m", 67, 185.0, 1.375, "lose", "", "Sam", null, null, null, null, null, null))).isEqualTo(new Targets(1950, 160, 181, 65, 2438));
	}

	@Test
	void neverGoesBelowTheCalorieFloor() {
		Profile small = new Profile(70, "m", 60, 90.0, 1.2, "lose", "", "Test", null, null, null, null, null, null);
		assertThat(Targets.of(small).kcal()).isEqualTo(1500);
	}

	@Test
	void typedGoalsWinAndTheRestFollowTheCalorieGoal() {
		assertThat(Targets.of(new Profile(27, "m", 67, 185.0, 1.375, "lose", "", "Sam", 2200, null, null, null, null, null)))
			.isEqualTo(new Targets(2200, 160, 226, 73, 2438));
		assertThat(Targets.of(new Profile(27, "m", 67, 185.0, 1.375, "lose", "", "Sam", 1800, 170, 150, 60, null, null)))
			.isEqualTo(new Targets(1800, 170, 150, 60, 2438));
	}

}
