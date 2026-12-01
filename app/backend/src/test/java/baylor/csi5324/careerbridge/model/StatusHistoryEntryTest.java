package baylor.csi5324.careerbridge.model;

import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.time.LocalDate;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

// NFR-UC14.4: the time of a stage change is kept beside its date; an entry from before the time was kept has none
class StatusHistoryEntryTest {

    private static final LocalDate DATE = LocalDate.of(2026, 11, 30);
    private static final Instant AT = Instant.parse("2026-11-30T23:30:00Z");

    @Test
    void anEntryKeepsTheInstantOfTheChange() {
        StatusHistoryEntry entry = new StatusHistoryEntry(ApplicationStatus.APPLIED, DATE, AT);

        assertEquals(AT, entry.getChangedAt());
        assertEquals(DATE, entry.getDate());
    }

    @Test
    void aWithdrawalKeepsItsReasonAndTime() {
        StatusHistoryEntry entry = new StatusHistoryEntry(ApplicationStatus.WITHDRAWN, DATE, "Moved away", AT);

        assertEquals(AT, entry.getChangedAt());
        assertEquals("Moved away", entry.getReason());
    }

    @Test
    void aRecruitersChangeKeepsTheRecruiterNoteAndTime() {
        Recruiter riley = new Recruiter();

        StatusHistoryEntry entry = StatusHistoryEntry.advancedBy(ApplicationStatus.SCREENING, DATE, AT, riley, "Strong");

        assertEquals(AT, entry.getChangedAt());
        assertEquals(riley, entry.getRecruiter());
        assertEquals("Strong", entry.getNote());
    }

    @Test
    void anEntryMadeWithOnlyADateHasNoTime() {
        assertNull(new StatusHistoryEntry(ApplicationStatus.APPLIED, DATE).getChangedAt());
    }
}
