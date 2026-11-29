# UC-08 main success scenario, steps 1-8
@UC-08 @main-success-scenario
Feature: UC-08 Register Recruiter and Organization

  Scenario: A visitor registers as a recruiter of a new organization, confirms the work email and the request waits for the administrator
    Given a visitor "Lee" who is not logged in
    When "Lee" registers as a recruiter of a new organization "Freight Co", with a work email at its website
    Then "Lee" is asked to confirm the work email
    When "Lee" opens the verification link
    Then "Lee" is told that the request is under review
    And the administrator has the request of "Lee" for a new organization "Freight Co" waiting for approval
