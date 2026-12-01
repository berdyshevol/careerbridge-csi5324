package baylor.csi5324.careerbridge.controller;

import baylor.csi5324.careerbridge.model.OfferLetter;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;

// The applicant, the recruiter and the administrator download the letter the same way
final class OfferLetterResponses {

    private OfferLetterResponses() {
    }

    static ResponseEntity<byte[]> pdf(OfferLetter letter) {
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_PDF)
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        ContentDisposition.attachment().filename(letter.getFileName()).build().toString())
                .body(letter.getContent());
    }
}
