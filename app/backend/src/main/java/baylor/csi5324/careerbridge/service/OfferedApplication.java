package baylor.csi5324.careerbridge.service;

import baylor.csi5324.careerbridge.model.Offer;

// CO-15.1 and CO-15.2 output: the application as the recruiter sees it, with the offer that was written
public record OfferedApplication(ApplicationReview review, Offer offer) {
}
