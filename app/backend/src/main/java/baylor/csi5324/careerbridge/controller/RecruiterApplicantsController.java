package baylor.csi5324.careerbridge.controller;

import baylor.csi5324.careerbridge.controller.dto.ActionRefusalResponse;
import baylor.csi5324.careerbridge.controller.dto.AdvanceApplicationRequest;
import baylor.csi5324.careerbridge.controller.dto.AdvanceApplicationsRequest;
import baylor.csi5324.careerbridge.controller.dto.AdvanceApplicationsResponse;
import baylor.csi5324.careerbridge.controller.dto.RecordInterviewOutcomeRequest;
import baylor.csi5324.careerbridge.controller.dto.RecordInterviewRequest;
import baylor.csi5324.careerbridge.controller.dto.RejectApplicationRequest;
import baylor.csi5324.careerbridge.controller.dto.ApplicationReviewResponse;
import baylor.csi5324.careerbridge.controller.dto.PostingApplicantsResponse;
import baylor.csi5324.careerbridge.model.ResumeSnapshot;
import baylor.csi5324.careerbridge.service.ApplicationActionRefusedException;
import baylor.csi5324.careerbridge.service.BatchAdvance;
import baylor.csi5324.careerbridge.service.InterviewDetails;
import baylor.csi5324.careerbridge.service.RecruiterApplicationsService;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.security.Principal;
import java.util.List;

// UC-14 steps 3-7; a posting or application of another organization is a 404 (BR-15, FR-UC14.9)
@RestController
@RequestMapping("/api/recruiter")
public class RecruiterApplicantsController {

    // Far more than one posting holds at one stage; it keeps one request from holding a row lock per application for long
    private static final int MOST_ADVANCED_TOGETHER = 50;

    private final RecruiterApplicationsService service;
    private final BatchAdvance batchAdvance;

    public RecruiterApplicantsController(RecruiterApplicationsService service, BatchAdvance batchAdvance) {
        this.service = service;
        this.batchAdvance = batchAdvance;
    }

    @GetMapping("/postings/{postingId}")
    public PostingApplicantsResponse viewPosting(Principal recruiter, @PathVariable Long postingId) {
        return PostingApplicantsResponse.from(service.viewPosting(recruiter.getName(), postingId));
    }

    @GetMapping("/applications/{applicationId}")
    public ApplicationReviewResponse reviewApplication(Principal recruiter, @PathVariable Long applicationId) {
        return ApplicationReviewResponse.from(service.reviewApplication(recruiter.getName(), applicationId));
    }

    @PostMapping("/applications/{applicationId}/advance")
    public ResponseEntity<?> advanceApplication(Principal recruiter, @PathVariable Long applicationId,
                                                @RequestBody AdvanceApplicationRequest body) {
        // Without the stage the recruiter saw, a replayed request would move the application twice
        if (body.fromStage() == null) {
            return ResponseEntity.badRequest().body("Say which stage the application is at.");
        }
        try {
            return ResponseEntity.ok(ApplicationReviewResponse.from(service.advanceApplication(
                    recruiter.getName(), applicationId, body.fromStage(), body.note())));
        } catch (ApplicationActionRefusedException refused) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(ActionRefusalResponse.from(refused));
        }
    }

    // Extension 5d: always a 200 once the request is valid, because a refusal of one application is a result
    @PostMapping("/applications/advance")
    public ResponseEntity<?> advanceApplications(Principal recruiter, @RequestBody AdvanceApplicationsRequest body) {
        if (body.items() == null || body.items().isEmpty()) {
            return ResponseEntity.badRequest().body("Choose at least one application.");
        }
        if (body.items().size() > MOST_ADVANCED_TOGETHER) {
            return ResponseEntity.badRequest()
                    .body("Choose at most " + MOST_ADVANCED_TOGETHER + " applications at a time.");
        }
        // Without the stage the recruiter saw, a replayed request would move an application twice
        if (body.items().stream().anyMatch(item -> item == null || item.applicationId() == null
                || item.fromStage() == null)) {
            return ResponseEntity.badRequest().body("Say which stage each application is at.");
        }
        if (body.items().stream().map(AdvanceApplicationsRequest.Item::applicationId).distinct().count()
                != body.items().size()) {
            return ResponseEntity.badRequest().body("Choose each application only once.");
        }
        List<BatchAdvance.Item> items = body.items().stream()
                .map(item -> new BatchAdvance.Item(item.applicationId(), item.fromStage())).toList();
        return ResponseEntity.ok(AdvanceApplicationsResponse.from(batchAdvance.advance(recruiter.getName(), items)));
    }

    @PostMapping("/applications/{applicationId}/reject")
    public ResponseEntity<?> rejectApplication(Principal recruiter, @PathVariable Long applicationId,
                                               @RequestBody RejectApplicationRequest body) {
        // Without the stage the recruiter saw, a rejection could land on an application that has moved on
        if (body.fromStage() == null) {
            return ResponseEntity.badRequest().body("Say which stage the application is at.");
        }
        try {
            return ResponseEntity.ok(ApplicationReviewResponse.from(service.rejectApplication(
                    recruiter.getName(), applicationId, body.fromStage(), body.reason(), body.comment())));
        } catch (ApplicationActionRefusedException refused) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(ActionRefusalResponse.from(refused));
        }
    }

    @PostMapping("/applications/{applicationId}/interviews")
    public ResponseEntity<?> recordInterview(Principal recruiter, @PathVariable Long applicationId,
                                             @RequestBody RecordInterviewRequest body) {
        try {
            return ResponseEntity.ok(ApplicationReviewResponse.from(service.recordInterview(recruiter.getName(),
                    applicationId, new InterviewDetails(body.scheduledTime(), body.format(), body.location(),
                            body.interviewers()))));
        } catch (ApplicationActionRefusedException refused) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(ActionRefusalResponse.from(refused));
        }
    }

    @PutMapping("/applications/{applicationId}/interviews/{interviewId}/outcome")
    public ResponseEntity<?> recordInterviewOutcome(Principal recruiter, @PathVariable Long applicationId,
                                                    @PathVariable Long interviewId,
                                                    @RequestBody RecordInterviewOutcomeRequest body) {
        try {
            return ResponseEntity.ok(ApplicationReviewResponse.from(service.recordInterview(recruiter.getName(),
                    applicationId, interviewId, body.outcome(), body.notes())));
        } catch (ApplicationActionRefusedException refused) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(ActionRefusalResponse.from(refused));
        }
    }

    @GetMapping("/applications/{applicationId}/resume")
    public ResponseEntity<byte[]> downloadResume(Principal recruiter, @PathVariable Long applicationId) {
        ResumeSnapshot snapshot = service.resumeOf(recruiter.getName(), applicationId);
        if (snapshot.getContent() == null) {
            return ResponseEntity.notFound().build();
        }
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(snapshot.getFileType()))
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        ContentDisposition.attachment().filename(snapshot.getFileName()).build().toString())
                .body(snapshot.getContent());
    }
}
