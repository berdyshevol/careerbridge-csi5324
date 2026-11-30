package baylor.csi5324.careerbridge.controller;

import baylor.csi5324.careerbridge.repository.ApplicantRepository;
import baylor.csi5324.careerbridge.repository.ResumeRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.http.HttpStatus;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class ApplicantProfileFailureTest {

    private static final DataAccessResourceFailureException DATABASE_DOWN =
            new DataAccessResourceFailureException("database down");

    @LocalServerPort
    private int port;

    @MockitoSpyBean
    private ApplicantRepository applicantRepository;

    @MockitoSpyBean
    private ResumeRepository resumeRepository;

    private final HttpClient client = HttpClient.newHttpClient();
    private String token;

    @BeforeEach
    void registersAnApplicant() throws Exception {
        String email = "profile-failure-" + System.nanoTime() + "@example.com";
        HttpResponse<String> answer = client.send(request("/api/applicants")
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString("{\"fullName\": \"Pat Kim\", \"email\": \"" + email
                        + "\", \"password\": \"Sunrise-2026x\"}"))
                .build(), HttpResponse.BodyHandlers.ofString());
        Matcher found = Pattern.compile("\"token\"\\s*:\\s*\"([^\"]+)\"").matcher(answer.body());
        assertTrue(found.find(), answer.body());
        token = found.group(1);
    }

    @Test
    void aProfileSaveThatFailsIsAnswered500AndKeepsTheSavedDetails() throws Exception {
        assertEquals(HttpStatus.OK.value(), saveHeadline("Data analyst").statusCode());
        doThrow(DATABASE_DOWN).when(applicantRepository).save(any());

        HttpResponse<String> answer = saveHeadline("Data engineer");

        assertEquals(HttpStatus.INTERNAL_SERVER_ERROR.value(), answer.statusCode());
        assertTrue(profile().contains("\"headline\":\"Data analyst\""), profile());
    }

    @Test
    void anUploadThatFailsAfterSavingTheNewResumeIsAnswered500AndKeepsThePreviousOne() throws Exception {
        assertEquals(HttpStatus.CREATED.value(), upload("first.pdf").statusCode());
        long resumes = resumeRepository.count();
        doThrow(DATABASE_DOWN).when(resumeRepository).delete(any());

        HttpResponse<String> answer = upload("second.pdf");

        assertEquals(HttpStatus.INTERNAL_SERVER_ERROR.value(), answer.statusCode());
        assertTrue(profile().contains("\"fileName\":\"first.pdf\""), profile());
        assertEquals(resumes, resumeRepository.count());
    }

    @Test
    void aDeletionThatFailsIsAnswered500AndKeepsTheResume() throws Exception {
        assertEquals(HttpStatus.CREATED.value(), upload("first.pdf").statusCode());
        long resumes = resumeRepository.count();
        doThrow(DATABASE_DOWN).when(resumeRepository).delete(any());

        HttpResponse<String> answer = client.send(authorized("/api/applicant/resume").DELETE().build(),
                HttpResponse.BodyHandlers.ofString());

        assertEquals(HttpStatus.INTERNAL_SERVER_ERROR.value(), answer.statusCode());
        assertTrue(profile().contains("\"fileName\":\"first.pdf\""), profile());
        assertEquals(resumes, resumeRepository.count());
    }

    private HttpResponse<String> saveHeadline(String headline) throws Exception {
        return client.send(authorized("/api/applicant/profile")
                .header("Content-Type", "application/json")
                .PUT(HttpRequest.BodyPublishers.ofString("{\"firstName\": \"Pat\", \"lastName\": \"Kim\", \"headline\": \""
                        + headline + "\"}"))
                .build(), HttpResponse.BodyHandlers.ofString());
    }

    private HttpResponse<String> upload(String fileName) throws Exception {
        return client.send(authorized("/api/applicant/resume")
                .header("Content-Type", "multipart/form-data; boundary=careerbridge-boundary")
                .POST(HttpRequest.BodyPublishers.ofString("--careerbridge-boundary\r\n"
                        + "Content-Disposition: form-data; name=\"file\"; filename=\"" + fileName + "\"\r\n"
                        + "Content-Type: application/pdf\r\n\r\n%PDF-1.4\r\n--careerbridge-boundary--\r\n"))
                .build(), HttpResponse.BodyHandlers.ofString());
    }

    private String profile() throws Exception {
        return client.send(authorized("/api/applicant/profile").build(), HttpResponse.BodyHandlers.ofString()).body();
    }

    private HttpRequest.Builder authorized(String path) {
        return request(path).header("Authorization", "Bearer " + token);
    }

    private HttpRequest.Builder request(String path) {
        return HttpRequest.newBuilder(URI.create("http://localhost:" + port + path));
    }
}
