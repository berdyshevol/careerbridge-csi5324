# UC-08 extension 4b; meaningful errors
@UC-08 @extension-4b @meaningful-errors
Feature: UC-08 Register Recruiter and Organization

  Scenario: A recruiter registration is refused when an account already exists for the email
    Given an applicant "Sam" is registered
    When a visitor registers as a recruiter with the email address of "Sam"
    Then the registration is refused because an account already exists for that email
    And the visitor is offered to log in instead
    And "Sam" still has only the original account
    And the administrator has no request of "Sam"
