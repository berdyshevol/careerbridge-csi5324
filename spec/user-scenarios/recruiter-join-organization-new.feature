# UC-09 extension 3a
@UC-09 @extension-3a
Feature: UC-09 Join Additional Organization

  Scenario: A recruiter registers an organization that is not listed and asks to join it
    Given a recruiter "Kim" of the approved organization "Freight Co"
    And "Kim" is logged in
    When "Kim" registers the new organization "Delta Co" to join it as "Founder", because "I started it."
    Then "Delta Co" is listed as Pending among the memberships of "Kim"
    And the administrator has the request of "Kim" for an additional new organization "Delta Co" waiting for approval
