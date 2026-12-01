package baylor.csi5324.careerbridge.config;

import baylor.csi5324.careerbridge.model.Organization;
import baylor.csi5324.careerbridge.repository.OrganizationRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// ADR-0010: every write asks for its role; reading postings, logging in and registering need none (BR-3)
@SpringBootTest
class AccessByRoleTest {

    @Autowired
    private WebApplicationContext context;

    @Autowired
    private OrganizationRepository organizationRepository;

    private MockMvc mockMvc;
    private String blankPosting;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        // An organization of its own: other tests share the database, so no id is certain to exist
        long organizationId = organizationRepository.save(new Organization("Access By Role " + System.nanoTime())).getOrganizationId();
        blankPosting = "{\"organizationId\": " + organizationId + ", \"title\": \" \", \"numberOfOpenings\": 1}";
    }

    private static RequestPostProcessor as(String role) {
        return jwt().jwt(token -> token.subject("jordan.lee@example.com"))
                .authorities(new SimpleGrantedAuthority("ROLE_" + role));
    }

    @Test
    void aVisitorReadsPostingsButWritesNothing() throws Exception {
        mockMvc.perform(get("/api/postings")).andExpect(status().isOk());
        mockMvc.perform(post("/api/postings/1/application"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/applicant/applications")).andExpect(status().isUnauthorized());
        // A GET under /api/postings, yet it starts the applicant's own application (UC-04)
        mockMvc.perform(get("/api/postings/1/application")).andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/postings").contentType(MediaType.APPLICATION_JSON).content(blankPosting))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/postings/1/submit")).andExpect(status().isUnauthorized());
    }

    @Test
    void onlyAnApplicantApplies() throws Exception {
        mockMvc.perform(post("/api/postings/1/application").with(as("RECRUITER")))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/postings/1/application").with(as("ADMINISTRATOR")))
                .andExpect(status().isForbidden());
        // Reaches the service: an unknown posting is the applicant's 404, not a refused role
        mockMvc.perform(post("/api/postings/999999/application").with(as("APPLICANT")))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/api/applicant/applications").with(as("ADMINISTRATOR")))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/applicant/applications").with(as("APPLICANT")))
                .andExpect(status().isOk());
    }

    @Test
    void onlyAnApplicantHasAProfile() throws Exception {
        mockMvc.perform(get("/api/applicant/profile")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/applicant/profile").with(as("RECRUITER"))).andExpect(status().isForbidden());
        mockMvc.perform(put("/api/applicant/profile").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(put("/api/applicant/profile").with(as("RECRUITER"))
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isForbidden());
        mockMvc.perform(multipart("/api/applicant/resume").file(new MockMultipartFile("file", "cv.pdf", "application/pdf", new byte[1])))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(multipart("/api/applicant/resume").file(new MockMultipartFile("file", "cv.pdf", "application/pdf", new byte[1]))
                        .with(as("RECRUITER")))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/applicant/resume")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/applicant/resume").with(as("RECRUITER"))).andExpect(status().isForbidden());
        // Not even the Administrator reads an applicant's resume on file (BR-15)
        mockMvc.perform(get("/api/applicant/resume").with(as("ADMINISTRATOR"))).andExpect(status().isForbidden());
        mockMvc.perform(delete("/api/applicant/resume")).andExpect(status().isUnauthorized());
        mockMvc.perform(delete("/api/applicant/resume").with(as("RECRUITER"))).andExpect(status().isForbidden());
        mockMvc.perform(delete("/api/applicant/resume").with(as("ADMINISTRATOR"))).andExpect(status().isForbidden());
        mockMvc.perform(get("/api/applicant/profile").with(as("APPLICANT")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value("jordan.lee@example.com"));
    }

    @Test
    void loggingInAndRegisteringNeedNoToken() throws Exception {
        mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\": \"riley.chen@example.com\", \"password\": \"Demo-test-1\"}"))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/applicants").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fullName\": \"Pat Kim\", \"email\": \"pat-role-" + System.nanoTime()
                                + "@example.com\", \"password\": \"Sunrise-2026x\"}"))
                .andExpect(status().isCreated());
    }

    @Test
    void onlyTheAdministratorSeesTheUsers() throws Exception {
        mockMvc.perform(get("/api/admin/users")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/admin/users").with(as("APPLICANT"))).andExpect(status().isForbidden());
        mockMvc.perform(get("/api/admin/users").with(as("RECRUITER"))).andExpect(status().isForbidden());
        mockMvc.perform(get("/api/admin/users").with(as("ADMINISTRATOR"))).andExpect(status().isOk());
    }

    @Test
    void onlyTheApplicantReadsTheOfferLetterOnTheirRoute() throws Exception {
        String letter = "/api/applicant/applications/999999/offer/letter";

        mockMvc.perform(get(letter)).andExpect(status().isUnauthorized());
        mockMvc.perform(get(letter).with(as("RECRUITER"))).andExpect(status().isForbidden());
        mockMvc.perform(get(letter).with(as("ADMINISTRATOR"))).andExpect(status().isForbidden());
        // Allowed through, so the unknown application is a plain not-found
        mockMvc.perform(get(letter).with(as("APPLICANT"))).andExpect(status().isNotFound());
    }

    @Test
    void onlyTheAdministratorReadsTheOfferLetterOnTheAdminRoute() throws Exception {
        String letter = "/api/admin/applications/999999/offer/letter";

        mockMvc.perform(get(letter)).andExpect(status().isUnauthorized());
        mockMvc.perform(get(letter).with(as("APPLICANT"))).andExpect(status().isForbidden());
        mockMvc.perform(get(letter).with(as("RECRUITER"))).andExpect(status().isForbidden());
        mockMvc.perform(get(letter).with(as("ADMINISTRATOR"))).andExpect(status().isNotFound());
    }

    @Test
    void onlyARecruiterCreatesAPosting() throws Exception {
        mockMvc.perform(post("/api/postings").with(as("APPLICANT"))
                        .contentType(MediaType.APPLICATION_JSON).content(blankPosting))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/postings/1/submit").with(as("APPLICANT"))).andExpect(status().isForbidden());
        mockMvc.perform(post("/api/postings/1/submit").with(as("ADMINISTRATOR"))).andExpect(status().isForbidden());
        mockMvc.perform(get("/api/postings/1/edit").with(as("APPLICANT"))).andExpect(status().isForbidden());
        mockMvc.perform(get("/api/postings/1/edit")).andExpect(status().isUnauthorized());
        mockMvc.perform(put("/api/postings/1").with(as("ADMINISTRATOR"))
                .contentType(MediaType.APPLICATION_JSON).content(blankPosting)).andExpect(status().isForbidden());
        // The edit lookup reads the token although it is a GET under /api/postings: it reaches the
        // service, which answers 404 for an unknown posting instead of 401
        mockMvc.perform(get("/api/postings/" + Long.MAX_VALUE + "/edit").with(as("RECRUITER")))
                .andExpect(status().isNotFound());
        mockMvc.perform(post("/api/postings/1/close").with(as("APPLICANT"))).andExpect(status().isForbidden());
        mockMvc.perform(post("/api/postings/1/close").with(as("ADMINISTRATOR"))).andExpect(status().isForbidden());
        mockMvc.perform(post("/api/postings/1/close")).andExpect(status().isUnauthorized());
        // Reaches the service, which refuses the blank title: the recruiter's mistake, in plain text
        mockMvc.perform(post("/api/postings").with(as("RECRUITER"))
                        .contentType(MediaType.APPLICATION_JSON).content(blankPosting))
                .andExpect(status().isBadRequest())
                .andExpect(content().string("Job title is required"));
    }

    @Test
    void onlyARecruiterListsTheOrganizationsPostings() throws Exception {
        mockMvc.perform(get("/api/recruiter/postings")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/recruiter/postings").with(as("APPLICANT"))).andExpect(status().isForbidden());
        mockMvc.perform(get("/api/recruiter/postings").with(as("ADMINISTRATOR"))).andExpect(status().isForbidden());
        mockMvc.perform(get("/api/recruiter/postings").with(as("RECRUITER"))).andExpect(status().isOk());
    }

    @Test
    void onlyARecruiterStartsExtendsOrRevisesAnOffer() throws Exception {
        String offer = "/api/recruiter/applications/1/offer";
        String terms = "{}";
        mockMvc.perform(get(offer)).andExpect(status().isUnauthorized());
        mockMvc.perform(post(offer).contentType(MediaType.APPLICATION_JSON).content(terms))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(put(offer).contentType(MediaType.APPLICATION_JSON).content(terms))
                .andExpect(status().isUnauthorized());
        for (String role : new String[]{"APPLICANT", "ADMINISTRATOR"}) {
            mockMvc.perform(get(offer).with(as(role))).andExpect(status().isForbidden());
            mockMvc.perform(post(offer).with(as(role)).contentType(MediaType.APPLICATION_JSON).content(terms))
                    .andExpect(status().isForbidden());
            mockMvc.perform(put(offer).with(as(role)).contentType(MediaType.APPLICATION_JSON).content(terms))
                    .andExpect(status().isForbidden());
        }
    }

    @Test
    void onlyARecruiterReadsTheOfferLetterOnTheRecruiterRoute() throws Exception {
        String letter = "/api/recruiter/applications/999999/offer/letter";

        mockMvc.perform(get(letter)).andExpect(status().isUnauthorized());
        mockMvc.perform(get(letter).with(as("APPLICANT"))).andExpect(status().isForbidden());
        mockMvc.perform(get(letter).with(as("ADMINISTRATOR"))).andExpect(status().isForbidden());
    }

    @Test
    void onlyARecruiterSendsAnOfferWithItsLetter() throws Exception {
        String offer = "/api/recruiter/applications/1/offer";
        MockMultipartFile terms = new MockMultipartFile("terms", "", "application/json", "{}".getBytes());

        mockMvc.perform(multipart(offer).file(terms)).andExpect(status().isUnauthorized());
        mockMvc.perform(multipart(HttpMethod.PUT, offer).file(terms)).andExpect(status().isUnauthorized());
        for (String role : new String[]{"APPLICANT", "ADMINISTRATOR"}) {
            mockMvc.perform(multipart(offer).file(terms).with(as(role))).andExpect(status().isForbidden());
            mockMvc.perform(multipart(HttpMethod.PUT, offer).file(terms).with(as(role)))
                    .andExpect(status().isForbidden());
        }
    }
}
