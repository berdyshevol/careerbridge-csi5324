package baylor.csi5324.careerbridge.controller.dto;

import baylor.csi5324.careerbridge.model.Offer;
import baylor.csi5324.careerbridge.model.OfferStatus;
import baylor.csi5324.careerbridge.service.OfferedApplication;

import java.time.LocalDate;

// The review is the one the other recruiter actions return; the offer is mapped here because it is an entity
// that must not be written after the session ends.
public record OfferedApplicationResponse(ApplicationReviewResponse application, Written offer) {

    public record Written(Long offerId, OfferStatus status, LocalDate dateExtended,
                          OfferStartResponse.Terms terms) {
    }

    public static OfferedApplicationResponse from(OfferedApplication offered) {
        Offer offer = offered.offer();
        return new OfferedApplicationResponse(ApplicationReviewResponse.from(offered.review()),
                new Written(offer.getOfferId(), offer.getStatus(), offer.getDateExtended(),
                        OfferStartResponse.termsOf(offer.getStartDate(), offer.getSalary(), offer.getTerms(),
                                // The letter is left out: the offer's file columns are formulas, stale in the entity
                                // that was just written
                                offer.getExpirationDate(), offer.getRevision(), null)));
    }
}
