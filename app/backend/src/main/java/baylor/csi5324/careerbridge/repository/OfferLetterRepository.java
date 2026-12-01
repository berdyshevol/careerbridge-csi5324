package baylor.csi5324.careerbridge.repository;

import baylor.csi5324.careerbridge.model.OfferLetter;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface OfferLetterRepository extends JpaRepository<OfferLetter, Long> {

    Optional<OfferLetter> findByOfferOfferId(Long offerId);
}
