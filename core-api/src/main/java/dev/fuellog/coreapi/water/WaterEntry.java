package dev.fuellog.coreapi.water;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.UUID;

public record WaterEntry(UUID id, LocalDate date, OffsetDateTime loggedAt, double ml) {
}
