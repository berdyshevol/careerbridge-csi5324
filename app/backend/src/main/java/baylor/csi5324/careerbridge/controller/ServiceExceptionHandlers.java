package baylor.csi5324.careerbridge.controller;

import baylor.csi5324.careerbridge.service.AccountGoneException;
import baylor.csi5324.careerbridge.service.ApplicationNotFoundException;
import baylor.csi5324.careerbridge.service.InterviewDetailsInvalidException;
import baylor.csi5324.careerbridge.service.InterviewNotFoundException;
import baylor.csi5324.careerbridge.service.OfferTermsInvalidException;
import baylor.csi5324.careerbridge.service.PostingNotFoundException;
import baylor.csi5324.careerbridge.service.RejectionReasonInvalidException;
import baylor.csi5324.careerbridge.service.StageNoteTooLongException;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestControllerAdvice;

// Refusals that several controllers share; one controller's own refusals stay in that controller
@RestControllerAdvice
public class ServiceExceptionHandlers {

    // 401, not 404: the frontend treats it as an ended session and asks the user to log in again
    @ExceptionHandler(AccountGoneException.class)
    @ResponseStatus(HttpStatus.UNAUTHORIZED)
    public String handleAccountGone(AccountGoneException ex) {
        return ex.getMessage();
    }

    @ExceptionHandler({PostingNotFoundException.class, ApplicationNotFoundException.class,
            InterviewNotFoundException.class})
    @ResponseStatus(HttpStatus.NOT_FOUND)
    public String handleNotFound(RuntimeException ex) {
        return ex.getMessage();
    }

    @ExceptionHandler(RejectionReasonInvalidException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    public String handleReasonInvalid(RejectionReasonInvalidException ex) {
        return ex.getMessage();
    }

    @ExceptionHandler(InterviewDetailsInvalidException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    public String handleInterviewInvalid(InterviewDetailsInvalidException ex) {
        return ex.getMessage();
    }

    @ExceptionHandler(StageNoteTooLongException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    public String handleNoteTooLong(StageNoteTooLongException ex) {
        return ex.getMessage();
    }

    @ExceptionHandler(OfferTermsInvalidException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    public String handleOfferTermsInvalid(OfferTermsInvalidException ex) {
        return ex.getMessage();
    }
}
