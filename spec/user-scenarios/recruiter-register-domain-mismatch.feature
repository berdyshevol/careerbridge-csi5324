# UC-08 extension 4d
@UC-08 @extension-4d
Feature: UC-08 Register Recruiter and Organization

  Scenario: A work email outside the organization's website is accepted but flagged for the administrator's closer review
    Given a visitor "Lee" who is not logged in
    When "Lee" registers as a recruiter of a new organization "Freight Co", with a work email at another domain
    And "Lee" opens the verification link
    Then "Lee" is told that the request is under review
    And the administrator has the request of "Lee" for a new organization "Freight Co" waiting for approval, flagged for closer review
