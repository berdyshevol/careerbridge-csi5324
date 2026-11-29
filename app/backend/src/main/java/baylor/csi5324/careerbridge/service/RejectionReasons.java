package baylor.csi5324.careerbridge.service;

import java.util.List;

// A18: the reasons a recruiter may give. "Posting closed" is the system's own and is not on the list.
public final class RejectionReasons {

    public static final List<String> ALL = List.of(
            "Does not meet the requirements",
            "Another candidate was selected",
            "Interview outcome",
            "Position no longer available",
            "Other");

    private RejectionReasons() {
    }
}
