package baylor.csi5324.careerbridge.service;

import baylor.csi5324.careerbridge.model.AccountStatus;
import baylor.csi5324.careerbridge.model.Applicant;
import baylor.csi5324.careerbridge.model.User;
import baylor.csi5324.careerbridge.repository.NotificationRepository;
import baylor.csi5324.careerbridge.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jwt.JwtDecoder;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

// UC-02 Register as Applicant, CO-02.1
@SpringBootTest
class RegistrationServiceTest {

    @Autowired
    private RegistrationService registrationService;

    @Autowired
    private LogInService logInService;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private JwtDecoder jwtDecoder;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private NotificationRepository notificationRepository;

    private static String freshEmail() {
        return "new-" + System.nanoTime() + "@example.com";
    }

    @Test
    void createsAnActiveApplicantAndLogsThemIn() {
        String email = freshEmail();

        LoggedIn loggedIn = registrationService.register("  Maria   del Carmen Ruiz ", email, "Sunrise-2026x");

        User saved = userRepository.findByEmailIgnoreCase(email).orElseThrow();
        assertInstanceOf(Applicant.class, saved);
        assertEquals("Maria del Carmen", saved.getFirstName());
        assertEquals("Ruiz", saved.getLastName());
        assertEquals(AccountStatus.ACTIVE, saved.getAccountStatus());
        assertNotEquals("Sunrise-2026x", saved.getPasswordHash());
        assertEquals(email, jwtDecoder.decode(loggedIn.token()).getSubject());
        // The new password works for the next log-in too
        assertEquals(email, logInService.logIn(email, "Sunrise-2026x").user().getEmail());
        assertTrue(notificationRepository.findByRecipientOrderByNotificationIdAsc(saved).isEmpty());
    }

    @Test
    void reportsEveryInvalidFieldAtOnce() {
        RegistrationRefusedException refused = assertThrows(RegistrationRefusedException.class,
                () -> registrationService.register(" ", "not-an-email", "short1"));

        assertEquals(Map.of(
                "fullName", "Enter your full name.",
                "email", "Enter an email address like name@example.com.",
                "password", RegistrationService.PASSWORD_POLICY), refused.getFieldErrors());
    }

    @Test
    void storesTheEmailInLowerCaseAndSplitsNamesOnAnySpace() {
        String email = "Mixed." + System.nanoTime() + "@Example.com";

        registrationService.register("Pat\u00a0Kim", email, "Sunrise-2026x");

        User saved = userRepository.findByEmailIgnoreCase(email).orElseThrow();
        assertEquals(email.toLowerCase(), saved.getEmail());
        assertEquals("Pat", saved.getFirstName());
        assertEquals("Kim", saved.getLastName());
    }

    @Test
    void refusesTooLongFieldsAsFieldsNotAsADuplicate() {
        RegistrationRefusedException refused = assertThrows(RegistrationRefusedException.class,
                () -> registrationService.register("Pat " + "K".repeat(300), "a".repeat(300) + "@example.com",
                        "Sunrise-2026x" + "\uD83D\uDE00".repeat(20)));

        assertEquals(java.util.Set.of("fullName", "email", "password"), refused.getFieldErrors().keySet());
    }

    @Test
    void needsAFirstAndALastName() {
        String email = freshEmail();
        RegistrationRefusedException refused = assertThrows(RegistrationRefusedException.class,
                () -> registrationService.register("Cher", email, "Sunrise-2026x"));
        assertEquals("Enter your first and last name.", refused.getFieldErrors().get("fullName"));
        assertTrue(userRepository.findByEmailIgnoreCase(email).isEmpty());
    }

    @Test
    void appliesThePasswordPolicy() {
        for (String weak : new String[] {"onlyletters!", "1234567890", "Short-1a", ""}) {
            String email = freshEmail();
            RegistrationRefusedException refused = assertThrows(RegistrationRefusedException.class,
                    () -> registrationService.register("Pat Kim", email, weak));
            assertEquals(Map.of("password", RegistrationService.PASSWORD_POLICY), refused.getFieldErrors(), weak);
            assertTrue(userRepository.findByEmailIgnoreCase(email).isEmpty(), weak);
        }
    }

    @Test
    void refusesAnEmailThatIsAlreadyRegisteredWhateverItsCase() {
        String email = freshEmail();
        registrationService.register("Pat Kim", email, "Sunrise-2026x");

        AlreadyRegisteredException refused = assertThrows(AlreadyRegisteredException.class,
                () -> registrationService.register("Sam Other", email.toUpperCase(), "Moonrise-2026y"));
        assertEquals("An account already exists for this email address. Log in instead.", refused.getMessage());
        assertEquals("Kim", userRepository.findByEmailIgnoreCase(email).orElseThrow().getLastName());
        assertEquals(email, logInService.logIn(email, "Sunrise-2026x").user().getEmail());
        assertThrows(AlreadyRegisteredException.class,
                () -> registrationService.register("Riley Chen", "riley.chen@example.com", "Sunrise-2026x"));
    }

    @Test
    void storesThePasswordAsASaltedBcryptHash() {
        String first = freshEmail();
        String second = freshEmail();
        registrationService.register("Pat Kim", first, "Sunrise-2026x");
        registrationService.register("Sam Lee", second, "Sunrise-2026x");

        String firstHash = userRepository.findByEmailIgnoreCase(first).orElseThrow().getPasswordHash();
        String secondHash = userRepository.findByEmailIgnoreCase(second).orElseThrow().getPasswordHash();
        assertTrue(firstHash.startsWith("{bcrypt}"), firstHash);
        assertTrue(passwordEncoder.matches("Sunrise-2026x", firstHash));
        assertNotEquals(firstHash, secondHash);
    }
}
