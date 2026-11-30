package baylor.csi5324.careerbridge.service;

import java.math.BigDecimal;
import java.time.LocalDate;

// The terms a recruiter gives in UC-15 step 4 (offerTerms of CO-15.1 and CO-15.2)
public record OfferTerms(LocalDate startDate, Compensation compensation, String otherTerms,
                         LocalDate responseDeadline) {

    public enum Period {
        YEARLY("year"), MONTHLY("month"), HOURLY("hour");

        private final String unit;

        Period(String unit) {
            this.unit = unit;
        }

        public String getUnit() {
            return unit;
        }
    }

    public record Compensation(BigDecimal amount, String currency, Period period) {
    }
}
