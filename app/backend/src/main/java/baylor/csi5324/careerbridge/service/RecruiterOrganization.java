package baylor.csi5324.careerbridge.service;

import baylor.csi5324.careerbridge.model.AccountStatus;
import baylor.csi5324.careerbridge.model.MembershipStatus;
import baylor.csi5324.careerbridge.model.Organization;
import baylor.csi5324.careerbridge.model.OrganizationMembership;
import baylor.csi5324.careerbridge.model.Recruiter;
import baylor.csi5324.careerbridge.repository.OrganizationMembershipRepository;
import baylor.csi5324.careerbridge.repository.RecruiterRepository;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;

// The organizations a recruiter acts for are their Active OrganizationMemberships (BR-14, A16, UC-09).
// A recruiter works in one at a time, chosen in the header (UC-09 special requirements, FR-UC14.11);
// until they choose, or once the chosen one is no longer Active, the one they joined first.
@Component
public class RecruiterOrganization {

    private final RecruiterRepository recruiterRepository;
    private final OrganizationMembershipRepository membershipRepository;

    public RecruiterOrganization(RecruiterRepository recruiterRepository,
                                 OrganizationMembershipRepository membershipRepository) {
        this.recruiterRepository = recruiterRepository;
        this.membershipRepository = membershipRepository;
    }

    // The organization the recruiter works in now: empty when they have no Active membership
    public Optional<Organization> activeOrganizationOf(String recruiterEmail) {
        List<Organization> active = activeOrganizations(recruiterEmail);
        Optional<Organization> chosen = recruiterRepository.findByEmailIgnoreCase(recruiterEmail)
                .map(Recruiter::getActingOrganization)
                .flatMap(acting -> active.stream().filter(sameAs(acting)).findFirst());
        return chosen.or(() -> active.stream().findFirst());
    }

    public List<Organization> activeOrganizationsOf(String recruiterEmail) {
        return activeOrganizations(recruiterEmail);
    }

    @Transactional
    public Organization switchTo(String recruiterEmail, Long organizationId) {
        Organization target = activeOrganizations(recruiterEmail).stream()
                .filter(organization -> organization.getOrganizationId().equals(organizationId))
                .findFirst()
                .orElseThrow(() -> new OrganizationNotFoundForRecruiterException(organizationId));
        Recruiter recruiter = recruiterRepository.findByEmailIgnoreCase(recruiterEmail).orElseThrow();
        recruiter.setActingOrganization(target);
        recruiterRepository.save(recruiter);
        return target;
    }

    private static java.util.function.Predicate<Organization> sameAs(Organization other) {
        return organization -> other != null && organization.getOrganizationId().equals(other.getOrganizationId());
    }

    public boolean isActiveMember(String recruiterEmail, Organization organization) {
        return activeOrganizations(recruiterEmail).stream()
                .anyMatch(member -> member.getOrganizationId().equals(organization.getOrganizationId()));
    }

    private List<Organization> activeOrganizations(String recruiterEmail) {
        // FR-ADM.2: a deactivated recruiter acts for no organization, even in a session opened before
        return recruiterRepository.findByEmailIgnoreCase(recruiterEmail)
                .filter(recruiter -> recruiter.getAccountStatus() == AccountStatus.ACTIVE)
                .map(recruiter -> membershipRepository.findByRecruiterOrderByRequestedAtAscMembershipIdAsc(recruiter)
                        .stream()
                        .filter(membership -> membership.getStatus() == MembershipStatus.ACTIVE)
                        .map(OrganizationMembership::getOrganization)
                        .toList())
                .orElse(List.of());
    }
}
