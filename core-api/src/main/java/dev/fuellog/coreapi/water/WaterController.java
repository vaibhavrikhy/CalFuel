package dev.fuellog.coreapi.water;

import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import dev.fuellog.coreapi.web.CurrentUser;
import dev.fuellog.coreapi.web.NotFoundException;
import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/water")
public class WaterController {

	private final WaterRepository water;

	public WaterController(WaterRepository water) {
		this.water = water;
	}

	@PostMapping
	ResponseEntity<WaterEntry> add(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody WaterInput in) {
		return ResponseEntity.status(HttpStatus.CREATED).body(water.insert(CurrentUser.id(jwt), in));
	}

	@DeleteMapping("/{id}")
	ResponseEntity<Void> delete(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
		if (!water.delete(CurrentUser.id(jwt), id)) {
			throw new NotFoundException("Water entry");
		}
		return ResponseEntity.noContent().build();
	}

	@GetMapping("/settings")
	WaterSettings settings(@AuthenticationPrincipal Jwt jwt) {
		return water.settings(CurrentUser.id(jwt));
	}

	@PutMapping("/settings")
	WaterSettings saveSettings(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody WaterSettings in) {
		return water.saveSettings(CurrentUser.id(jwt), in);
	}

}
