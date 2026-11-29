package baylor.csi5324.careerbridge.controller;

import baylor.csi5324.careerbridge.repository.UserRepository;
import baylor.csi5324.careerbridge.service.LogInService;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpStatus;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.doThrow;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class RegistrationFailureTest {

    @LocalServerPort
    private int port;

    @MockitoSpyBean
    private UserRepository userRepository;

    @MockitoSpyBean
    private LogInService logInService;

    private final HttpClient client = HttpClient.newHttpClient();

    @Test
    void aRegistrationThatFailsAfterSavingIsAnswered500AndSavesNoAccount() throws Exception {
        String email = "failure-" + System.nanoTime() + "@example.com";
        doThrow(new IllegalStateException("token signing failed")).when(logInService).startSession(any());

        HttpResponse<String> answer = register("Pat Kim", email);

        assertEquals(HttpStatus.INTERNAL_SERVER_ERROR.value(), answer.statusCode());
        assertTrue(userRepository.findByEmailIgnoreCase(email).isEmpty());
    }

    @Test
    void twoRegistrationsOfOneEmailAtTheSameMomentLeaveOneAccountAndAnswer409() throws Exception {
        String email = "same-moment-" + System.nanoTime() + "@example.com";
        assertEquals(HttpStatus.CREATED.value(), register("Pat Kim", email).statusCode());
        doReturn(Optional.empty()).when(userRepository).findByEmailIgnoreCase(email);

        HttpResponse<String> answer = register("Sam Other", email);

        assertEquals(HttpStatus.CONFLICT.value(), answer.statusCode());
        assertEquals("An account already exists for this email address. Log in instead.", answer.body());
    }

    private HttpResponse<String> register(String fullName, String email) throws Exception {
        String body = "{\"fullName\": \"" + fullName + "\", \"email\": \"" + email + "\", \"password\": \"Sunrise-2026x\"}";
        return client.send(HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/applicants"))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(body))
                .build(), HttpResponse.BodyHandlers.ofString());
    }
}
