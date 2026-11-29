package baylor.csi5324.careerbridge.controller;

import baylor.csi5324.careerbridge.repository.JobPostingRepository;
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

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class SearchFailureTest {

    @LocalServerPort
    private int port;

    @MockitoSpyBean
    private JobPostingRepository jobPostingRepository;

    @Test
    void aSearchWhoseDatabaseFailsIsAnswered500() throws Exception {
        doThrow(new DataAccessResourceFailureException("database down"))
                .when(jobPostingRepository).findWithDeadlineFrom(any(), any());

        HttpResponse<String> answer = HttpClient.newHttpClient().send(
                HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/postings?keyword=analyst")).build(),
                HttpResponse.BodyHandlers.ofString());

        assertEquals(HttpStatus.INTERNAL_SERVER_ERROR.value(), answer.statusCode());
    }
}
