package dev.fuellog.coreapi.skin;

import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import dev.fuellog.coreapi.web.BadRequestException;
import dev.fuellog.coreapi.web.CurrentUser;
import dev.fuellog.coreapi.web.NotFoundException;
import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/skin-notes")
public class SkinNoteController {

	private final SkinNoteRepository notes;

	public SkinNoteController(SkinNoteRepository notes) {
		this.notes = notes;
	}

	@PostMapping
	ResponseEntity<SkinNote> create(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody SkinNoteInput in) {
		boolean hasText = in.text() != null && !in.text().isBlank();
		boolean hasTags = in.tags() != null && !in.tags().isEmpty();
		if (in.severity() == null && in.score() == null && !hasText && !hasTags) {
			throw new BadRequestException("Pick how your skin is, or write a note.");
		}
		return ResponseEntity.status(HttpStatus.CREATED).body(notes.insert(CurrentUser.id(jwt), in));
	}

	@DeleteMapping("/{id}")
	ResponseEntity<Void> delete(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
		if (!notes.delete(CurrentUser.id(jwt), id)) {
			throw new NotFoundException("Skin note");
		}
		return ResponseEntity.noContent().build();
	}

}
