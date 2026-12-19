package dev.fuellog.coreapi.profile;

import java.util.UUID;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import dev.fuellog.coreapi.web.BadRequestException;
import dev.fuellog.coreapi.web.CurrentUser;
import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/profile")
public class ProfileController {

	public record ProfileResponse(Profile profile, Targets targets) {
	}

	private final ProfileRepository profiles;

	public ProfileController(ProfileRepository profiles) {
		this.profiles = profiles;
	}

	@GetMapping
	ProfileResponse get(@AuthenticationPrincipal Jwt jwt) {
		return profiles.find(CurrentUser.id(jwt)).map(p -> new ProfileResponse(p, Targets.of(p)))
			.orElse(new ProfileResponse(null, null));
	}

	@PutMapping
	ProfileResponse put(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody Profile p) {
		if (!Profile.ACTIVITY_LEVELS.contains(p.activity())) {
			throw new BadRequestException("Activity must be one of 1.2, 1.375, 1.55 or 1.725.");
		}
		UUID userId = CurrentUser.id(jwt);
		Profile clean = new Profile(p.age(), p.sex(), p.heightIn(), p.weightLb(), p.activity(), p.goal(), p.healthNotes().strip(),
				p.displayName().strip(), p.customKcal(), p.customProtein(), p.customCarbs(), p.customFat(),
				p.age() < Profile.DRINKING_AGE ? Boolean.FALSE : p.drinksAlcohol(), p.tracksSkin());
		profiles.save(userId, clean);
		return new ProfileResponse(clean, Targets.of(clean));
	}

}
