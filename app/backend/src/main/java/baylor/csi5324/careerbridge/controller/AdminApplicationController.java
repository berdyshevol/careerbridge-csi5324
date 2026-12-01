package baylor.csi5324.careerbridge.controller;

import baylor.csi5324.careerbridge.service.OfferLetterService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

// Only the Administrator reaches /api/admin/** (SecurityConfig)
@RestController
@RequestMapping("/api/admin/applications")
public class AdminApplicationController {

    private final OfferLetterService offerLetterService;

    public AdminApplicationController(OfferLetterService offerLetterService) {
        this.offerLetterService = offerLetterService;
    }

    @GetMapping("/{applicationId}/offer/letter")
    public ResponseEntity<byte[]> downloadOfferLetter(@PathVariable Long applicationId) {
        return OfferLetterResponses.pdf(offerLetterService.forAdministrator(applicationId));
    }
}
