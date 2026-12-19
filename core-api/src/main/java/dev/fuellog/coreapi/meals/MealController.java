package dev.fuellog.coreapi.meals;

import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import java.util.List;

import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import dev.fuellog.coreapi.web.CurrentUser;
import dev.fuellog.coreapi.web.NotFoundException;
import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/meals")
public class MealController {

	private final MealRepository meals;

	public MealController(MealRepository meals) {
		this.meals = meals;
	}

	@PostMapping
	ResponseEntity<Meal> create(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody MealInput in) {
		return ResponseEntity.status(HttpStatus.CREATED).body(meals.insert(CurrentUser.id(jwt), in));
	}

	@GetMapping("/frequent")
	List<MealRepository.Frequent> frequent(@AuthenticationPrincipal Jwt jwt, @RequestParam(defaultValue = "5") int limit) {
		return meals.frequent(CurrentUser.id(jwt), Math.max(1, Math.min(limit, 10)));
	}

	@PutMapping("/{id}")
	Meal update(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id, @Valid @RequestBody MealEdit in) {
		return meals.update(CurrentUser.id(jwt), id, in).orElseThrow(() -> new NotFoundException("Meal"));
	}

	@DeleteMapping("/{id}")
	ResponseEntity<Void> delete(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
		if (!meals.delete(CurrentUser.id(jwt), id)) {
			throw new NotFoundException("Meal");
		}
		return ResponseEntity.noContent().build();
	}

}
