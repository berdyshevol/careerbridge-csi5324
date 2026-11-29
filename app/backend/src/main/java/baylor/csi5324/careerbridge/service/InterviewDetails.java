package baylor.csi5324.careerbridge.service;

import java.time.LocalDateTime;

// CO-14.4 interviewDetails of a newly arranged interview; the location is a place or a meeting link
public record InterviewDetails(LocalDateTime scheduledTime, String format, String location, String interviewers) {
}
