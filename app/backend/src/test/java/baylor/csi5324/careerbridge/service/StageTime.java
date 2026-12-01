package baylor.csi5324.careerbridge.service;

import baylor.csi5324.careerbridge.model.StatusHistoryEntry;

import java.time.Instant;
import java.time.temporal.ChronoUnit;

import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

// NFR-UC14.4: a stage change is recorded with the date and the time it happened
final class StageTime {

    private StageTime() {
    }

    // Taken before the call under test; milliseconds, because the database keeps fewer digits than the clock
    static Instant before() {
        return Instant.now().truncatedTo(ChronoUnit.MILLIS);
    }

    static void assertRecordedSince(Instant before, StatusHistoryEntry entry) {
        Instant changedAt = entry.getChangedAt();
        assertNotNull(changedAt, "the " + entry.getStatus() + " entry has no time");
        assertTrue(!changedAt.isBefore(before) && !changedAt.isAfter(Instant.now()),
                "the " + entry.getStatus() + " entry was recorded at " + changedAt + ", not since " + before);
    }
}
