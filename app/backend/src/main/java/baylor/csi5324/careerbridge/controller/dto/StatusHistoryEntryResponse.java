package baylor.csi5324.careerbridge.controller.dto;

import baylor.csi5324.careerbridge.model.ApplicationStatus;
import baylor.csi5324.careerbridge.model.StatusHistoryEntry;

import java.time.Instant;
import java.time.LocalDate;

// changedAt is null for an entry made before the time was kept
public record StatusHistoryEntryResponse(ApplicationStatus status, LocalDate date, Instant changedAt) {

    public static StatusHistoryEntryResponse from(StatusHistoryEntry entry) {
        return new StatusHistoryEntryResponse(entry.getStatus(), entry.getDate(), entry.getChangedAt());
    }
}

