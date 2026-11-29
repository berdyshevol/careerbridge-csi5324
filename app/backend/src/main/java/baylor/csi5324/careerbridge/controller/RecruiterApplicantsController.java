package baylor.csi5324.careerbridge.controller;

import baylor.csi5324.careerbridge.controller.dto.ActionRefusalResponse;
import baylor.csi5324.careerbridge.controller.dto.AdvanceApplicationRequest;
import baylor.csi5324.careerbridge.controller.dto.RecordInterviewOutcomeRequest;
import baylor.csi5324.careerbridge.controller.dto.RecordInterviewRequest;
import baylor.csi5324.careerbridge.controller.dto.RejectApplicationRequest;
import baylor.csi5324.careerbridge.controller.dto.ApplicationReviewResponse;
import baylor.csi5324.careerbridge.controller.dto.PostingApplicantsResponse;
import baylor.csi5324.careerbridge.model.ResumeSnapshot;
import baylor.csi5324.careerbridge.service.ApplicationActionRefusedException;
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

// UC-14 steps 3-7; a posting or application of another organization is a 404 (BR-15, FR-UC14.9)
@RestController
@RequestMapping("/api/recruiter")
public class RecruiterApplicantsController {

    private final RecruiterApplicationsService service;

    public RecruiterApplicantsController(RecruiterApplicationsService service) {
        this.service = service;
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
