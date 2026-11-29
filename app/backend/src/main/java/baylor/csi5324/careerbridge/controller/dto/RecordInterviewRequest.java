package baylor.csi5324.careerbridge.controller.dto;

import java.time.LocalDateTime;

public record RecordInterviewRequest(LocalDateTime scheduledTime, String format, String location,
                                     String interviewers) {
}
