package baylor.csi5324.careerbridge.controller;

import baylor.csi5324.careerbridge.controller.dto.ActionRefusalResponse;
import baylor.csi5324.careerbridge.controller.dto.OfferStartResponse;
import baylor.csi5324.careerbridge.controller.dto.OfferTermsRequest;
import baylor.csi5324.careerbridge.controller.dto.OfferedApplicationResponse;
import baylor.csi5324.careerbridge.service.ApplicationActionRefusedException;
import baylor.csi5324.careerbridge.service.RecruiterOfferService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.security.Principal;

// UC-15; an application of another organization is a 404 (BR-15)
@RestController
@RequestMapping("/api/recruiter/applications/{applicationId}/offer")
public class RecruiterOfferController {

    private final RecruiterOfferService service;

    public RecruiterOfferController(RecruiterOfferService service) {
        this.service = service;
    }

    @GetMapping
    public ResponseEntity<?> startOffer(Principal recruiter, @PathVariable Long applicationId) {
        try {
            return ResponseEntity.ok(OfferStartResponse.from(service.startOffer(recruiter.getName(), applicationId)));
        } catch (ApplicationActionRefusedException refused) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(ActionRefusalResponse.from(refused));
        }
    }

    @PostMapping
    public ResponseEntity<?> extendOffer(Principal recruiter, @PathVariable Long applicationId,
                                         @RequestBody OfferTermsRequest body) {
        try {
            return ResponseEntity.ok(OfferedApplicationResponse.from(
                    service.extendOffer(recruiter.getName(), applicationId, body.terms())));
        } catch (ApplicationActionRefusedException refused) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(ActionRefusalResponse.from(refused));
        }
    }

    @PutMapping
    public ResponseEntity<?> reviseOffer(Principal recruiter, @PathVariable Long applicationId,
                                         @RequestBody OfferTermsRequest body) {
        try {
            return ResponseEntity.ok(OfferedApplicationResponse.from(service.reviseOffer(
                    recruiter.getName(), applicationId, body.terms(), body.expectedRevision())));
        } catch (ApplicationActionRefusedException refused) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(ActionRefusalResponse.from(refused));
        }
    }
}
