# UC-08 extension 4c
@UC-08 @extension-4c
Feature: UC-08 Register Recruiter and Organization

  Scenario: A visitor who enters an organization that is already registered asks to join it instead
    Given a recruiter "Kim" of the approved organization "Freight Co"
    And a visitor "Lee" who is not logged in
    When "Lee" registers as a recruiter of the organization "Freight Co", with a work email at its website
    Then "Lee" is told that "Freight Co" is already registered and offered to ask to join it
    When "Lee" asks to join "Freight Co" instead
    And "Lee" opens the verification link
    Then the administrator has the request of "Lee" to join "Freight Co" waiting for approval
