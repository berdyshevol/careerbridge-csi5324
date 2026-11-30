package baylor.csi5324.careerbridge.controller;

import baylor.csi5324.careerbridge.model.Organization;
import baylor.csi5324.careerbridge.service.OrganizationNotFoundForRecruiterException;
import baylor.csi5324.careerbridge.service.RecruiterOrganization;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.util.List;
import java.util.Optional;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class RecruiterActingOrganizationControllerTest {

    private static final String RECRUITER = "riley.chen@example.com";
    private static final String URL = "/api/recruiter/acting-organization";

    private final RecruiterOrganization recruiterOrganization = mock(RecruiterOrganization.class);
    private final MockMvc mockMvc = MockMvcBuilders
            .standaloneSetup(new RecruiterActingOrganizationController(recruiterOrganization))
            .setControllerAdvice(new MembershipExceptionHandlers()).build();
    private final Organization waco = organization(1L, "Waco Health Partners");
    private final Organization brazos = organization(2L, "Brazos Analytics");

    @Test
    void theRecruiterSeesTheOrganizationTheyActForAndTheOnesTheyCanSwitchTo() throws Exception {
        when(recruiterOrganization.activeOrganizationOf(RECRUITER)).thenReturn(Optional.of(waco));
        when(recruiterOrganization.activeOrganizationsOf(RECRUITER)).thenReturn(List.of(waco, brazos));

        mockMvc.perform(get(URL).principal(() -> RECRUITER))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.acting.name").value("Waco Health Partners"))
                .andExpect(jsonPath("$.organizations.length()").value(2))
                .andExpect(jsonPath("$.organizations[1].name").value("Brazos Analytics"));
    }

    @Test
    void aRecruiterWithoutAnActiveMembershipActsForNone() throws Exception {
        when(recruiterOrganization.activeOrganizationOf(RECRUITER)).thenReturn(Optional.empty());
        when(recruiterOrganization.activeOrganizationsOf(RECRUITER)).thenReturn(List.of());

        mockMvc.perform(get(URL).principal(() -> RECRUITER))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.acting").doesNotExist())
                .andExpect(jsonPath("$.organizations.length()").value(0));
    }

    @Test
    void switchingNamesTheOrganizationAndAnswersWithTheNewState() throws Exception {
        when(recruiterOrganization.activeOrganizationOf(RECRUITER)).thenReturn(Optional.of(brazos));
        when(recruiterOrganization.activeOrganizationsOf(RECRUITER)).thenReturn(List.of(waco, brazos));

        mockMvc.perform(put(URL).principal(() -> RECRUITER).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"organizationId\":2}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.acting.name").value("Brazos Analytics"));

        verify(recruiterOrganization).switchTo(RECRUITER, 2L);
    }

    @Test
    void anOrganizationTheRecruiterIsNotAnActiveMemberOfIsNotFound() throws Exception {
        when(recruiterOrganization.switchTo(RECRUITER, 9L)).thenThrow(new OrganizationNotFoundForRecruiterException(9L));

        mockMvc.perform(put(URL).principal(() -> RECRUITER).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"organizationId\":9}"))
                .andExpect(status().isNotFound());
    }

    private static Organization organization(Long id, String name) {
        Organization organization = new Organization(name);
        organization.setOrganizationId(id);
        return organization;
    }
}
