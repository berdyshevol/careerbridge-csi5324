# UC-08 extension 4a; input validation
@UC-08 @extension-4a @validation
Feature: UC-08 Register Recruiter and Organization

  Scenario: A recruiter registration with no job title and a weak password is refused on both and nothing is sent for review
    Given a visitor "Lee" who is not logged in
    When "Lee" registers as a recruiter with no job title and a password that does not meet the policy
    Then the registration is refused because the job title is missing
    And the registration is refused because the password needs at least 10 characters, including a letter and a number
    And the administrator has no request of "Lee"
