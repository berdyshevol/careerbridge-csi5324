package baylor.csi5324.careerbridge.service;

import baylor.csi5324.careerbridge.model.Application;
import baylor.csi5324.careerbridge.model.AuditAction;
import baylor.csi5324.careerbridge.model.AuditOutcome;
import baylor.csi5324.careerbridge.model.AuditTarget;
import baylor.csi5324.careerbridge.model.Offer;
import baylor.csi5324.careerbridge.model.OfferLetter;
import baylor.csi5324.careerbridge.model.Organization;
import baylor.csi5324.careerbridge.repository.ApplicationRepository;
import baylor.csi5324.careerbridge.repository.OfferLetterRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

// The letter is served whatever the offer's status (FR-UC07.12). Every refusal is the same not-found, so a caller
// learns nothing about applications that are not theirs (NFR-UC15.2). ApplicationService.viewOffer stays limited
// to the Offer stage because accepting and declining depend on it.
@Service
public class OfferLetterService {

    private final ApplicationRepository applicationRepository;
    private final OfferLetterRepository offerLetterRepository;
    private final RecruiterOrganization recruiterOrganization;
    private final AuditLog auditLog;

    public OfferLetterService(ApplicationRepository applicationRepository,
                              OfferLetterRepository offerLetterRepository,
                              RecruiterOrganization recruiterOrganization,
                              AuditLog auditLog) {
        this.applicationRepository = applicationRepository;
        this.recruiterOrganization = recruiterOrganization;
        this.auditLog = auditLog;
        this.offerLetterRepository = offerLetterRepository;
    }

    @Transactional(readOnly = true)
    public OfferLetter forApplicant(String applicantEmail, Long applicationId) {
        Application application = application(applicationId);
        if (!application.getApplicant().getEmail().equalsIgnoreCase(applicantEmail)) {
            throw new ApplicationNotFoundException(applicationId);
        }
        return letterOf(application, applicationId);
    }

    @Transactional(readOnly = true)
    public OfferLetter forAdministrator(Long applicationId) {
        return letterOf(application(applicationId), applicationId);
    }

    @Transactional(readOnly = true)
    public OfferLetter forRecruiter(String recruiterEmail, Long applicationId) {
        Application application = applicationRepository.findById(applicationId)
                .filter(found -> actsFor(recruiterEmail, found.getJobPosting().getOrganization()))
                .orElseThrow(() -> {
                    // An unknown id and a foreign one look the same; written before the exception leaves, as for
                    // the resume (FR-UC14.9)
                    auditLog.refused(recruiterEmail, AuditAction.DOWNLOAD_OFFER_LETTER, AuditOutcome.NOT_FOUND,
                            AuditTarget.APPLICATION, applicationId, null);
                    return new ApplicationNotFoundException(applicationId);
                });
        return letterOf(application, applicationId);
    }

    private boolean actsFor(String recruiterEmail, Organization organization) {
        return recruiterOrganization.activeOrganizationOf(recruiterEmail)
                .map(acting -> acting.getOrganizationId().equals(organization.getOrganizationId()))
                .orElse(false);
    }

    private Application application(Long applicationId) {
        return applicationRepository.findById(applicationId)
                .orElseThrow(() -> new ApplicationNotFoundException(applicationId));
    }

    private OfferLetter letterOf(Application application, Long applicationId) {
        Offer offer = application.getOffer();
        if (offer == null) {
            throw new ApplicationNotFoundException(applicationId);
        }
        return offerLetterRepository.findByOfferOfferId(offer.getOfferId())
                .orElseThrow(() -> new ApplicationNotFoundException(applicationId));
    }
}
