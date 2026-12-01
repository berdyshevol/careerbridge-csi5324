package baylor.csi5324.careerbridge.controller.dto;

import baylor.csi5324.careerbridge.service.OfferStart;
import baylor.csi5324.careerbridge.service.OfferTerms;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public record OfferStartResponse(Long applicationId, OfferStart.Mode mode, String jobTitle, String organizationName,
                                 int openings, long acceptedOffers, long outstandingOffers, List<OfferStart.Warning> warnings,
                                 Terms currentTerms, LocalDate defaultResponseDeadline) {

    // The offer keeps its pay as text ("95000 USD / year", written by RecruiterOfferService), so the object is
    // read back from that text; an offer whose text is in another form has a null compensation and the text alone.
    public record Terms(LocalDate startDate, Compensation compensation, String compensationText, String otherTerms,
                        LocalDate responseDeadline, int revision, OfferStart.CurrentLetter letter) {
    }

    public record Compensation(BigDecimal amount, String currency, OfferTerms.Period period) {
    }

    private static final Pattern STORED = Pattern.compile("(\\d+(?:\\.\\d+)?) ([A-Z]+) / (year|month|hour)");

    static Terms termsOf(LocalDate startDate, String stored, String otherTerms, LocalDate deadline, int revision,
                         OfferStart.CurrentLetter letter) {
        Compensation pay = null;
        Matcher match = stored == null ? null : STORED.matcher(stored);
        if (match != null && match.matches()) {
            OfferTerms.Period period = Arrays.stream(OfferTerms.Period.values())
                    .filter(candidate -> candidate.getUnit().equals(match.group(3))).findFirst().orElseThrow();
            pay = new Compensation(new BigDecimal(match.group(1)), match.group(2), period);
        }
        return new Terms(startDate, pay, stored, otherTerms, deadline, revision, letter);
    }

    public static OfferStartResponse from(OfferStart start) {
        OfferStart.CurrentTerms current = start.currentTerms();
        return new OfferStartResponse(start.applicationId(), start.mode(), start.jobTitle(), start.organizationName(), start.openings(),
                start.acceptedOffers(), start.outstandingOffers(), start.warnings(),
                current == null ? null : termsOf(current.startDate(), current.compensation(), current.otherTerms(),
                        current.responseDeadline(), current.revision(), current.letter()),
                start.defaultResponseDeadline());
    }
}
