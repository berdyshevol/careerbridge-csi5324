package baylor.csi5324.careerbridge.model;

import baylor.csi5324.careerbridge.repository.ApplicationRepository;
import baylor.csi5324.careerbridge.repository.OfferLetterRepository;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.transaction.annotation.Transactional;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

// Domain model, Offer Letter: file Name, file Size and content, at most one per Offer (row 16)
@SpringBootTest
@Transactional
class OfferLetterTest {

    @Autowired
    private ApplicationRepository applicationRepository;
    @Autowired
    private OfferLetterRepository offerLetterRepository;
    @Autowired
    private EntityManager entityManager;

    private Offer offer;

    @BeforeEach
    void anOfferWithoutALetter() {
        offer = applicationRepository.findAll().stream()
                .map(Application::getOffer).filter(o -> o != null).findFirst().orElseThrow();
        offerLetterRepository.deleteAll();
        entityManager.flush();
        entityManager.clear();
        offer = entityManager.find(Offer.class, offer.getOfferId());
    }

    @Test
    void anOfferWithoutALetterHasNoFileNameOrSize() {
        assertNull(offer.getOfferLetterFileName());
        assertNull(offer.getOfferLetterFileSize());
    }

    @Test
    void theOfferReadsTheLettersFileNameAndSizeWithoutItsContent() {
        byte[] pdf = "%PDF-1.7 offer".getBytes();
        offerLetterRepository.save(new OfferLetter(offer, "Offer_Letter.pdf", pdf));
        entityManager.flush();
        entityManager.clear();

        Offer reread = entityManager.find(Offer.class, offer.getOfferId());

        assertEquals("Offer_Letter.pdf", reread.getOfferLetterFileName());
        assertEquals(pdf.length, reread.getOfferLetterFileSize());
        OfferLetter letter = offerLetterRepository.findByOfferOfferId(offer.getOfferId()).orElseThrow();
        assertArrayEquals(pdf, letter.getContent());
    }

    @Test
    void deletingTheOfferDeletesItsLetter() {
        offerLetterRepository.saveAndFlush(new OfferLetter(offer, "Offer_Letter.pdf", new byte[]{1}));

        applicationRepository.delete(offer.getApplication());
        entityManager.flush();

        assertEquals(0, offerLetterRepository.count());
    }

    @Test
    void anOfferHasAtMostOneLetter() {
        offerLetterRepository.saveAndFlush(new OfferLetter(offer, "first.pdf", new byte[]{1}));

        assertThrows(DataIntegrityViolationException.class,
                () -> offerLetterRepository.saveAndFlush(new OfferLetter(offer, "second.pdf", new byte[]{2})));
    }
}
