package baylor.csi5324.careerbridge.controller;

import baylor.csi5324.careerbridge.service.OfferLetterService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.security.Principal;

// UC-15; an application of another organization is a 404 (BR-15, NFR-UC15.2)
@RestController
@RequestMapping("/api/recruiter/applications/{applicationId}/offer/letter")
public class RecruiterOfferLetterController {

    private final OfferLetterService offerLetterService;

    public RecruiterOfferLetterController(OfferLetterService offerLetterService) {
        this.offerLetterService = offerLetterService;
    }

    @GetMapping
    public ResponseEntity<byte[]> downloadOfferLetter(Principal recruiter, @PathVariable Long applicationId) {
        return OfferLetterResponses.pdf(offerLetterService.forRecruiter(recruiter.getName(), applicationId));
    }
}
