package baylor.csi5324.careerbridge.service;

import baylor.csi5324.careerbridge.model.ApplicationStatus;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;

// FR-UC14.8, CO-14.2 (extension 5d). A bean of its own and not @Transactional: each application is advanced by a
// call across beans, so it has a transaction and a row lock of its own and one that fails leaves the others alone.
@Service
public class BatchAdvance {

    public record Item(Long applicationId, ApplicationStatus fromStage) {
    }

    public record Result(Long applicationId, boolean moved, ApplicationStatus stage, String reason) {
    }

    private final RecruiterApplicationsService applications;

    public BatchAdvance(RecruiterApplicationsService applications) {
        this.applications = applications;
    }

    public List<Result> advance(String recruiterEmail, List<Item> items) {
        List<Result> results = new ArrayList<>();
        for (Item item : items) {
            try {
                ApplicationReview moved = applications.advanceApplication(recruiterEmail, item.applicationId(),
                        item.fromStage(), null);
                results.add(new Result(item.applicationId(), true, moved.stage(), null));
            } catch (ApplicationActionRefusedException refused) {
                results.add(new Result(item.applicationId(), false, refused.getCurrentStage(),
                        refused.getMessage()));
            } catch (ApplicationNotFoundException notFound) {
                // The same words for another organization's application and an unknown one (BR-15)
                results.add(new Result(item.applicationId(), false, null, "This application could not be found."));
            }
        }
        return results;
    }
}
