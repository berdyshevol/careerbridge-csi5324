package baylor.csi5324.careerbridge.service;

import java.time.LocalDateTime;

public record InterviewDetails(LocalDateTime scheduledTime, String format, String location, String interviewers) {
}
