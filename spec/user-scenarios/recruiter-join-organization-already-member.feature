# UC-09 extension 6a; meaningful errors
@UC-09 @extension-6a @meaningful-errors
Feature: UC-09 Join Additional Organization

  Scenario: A recruiter who asks to join an organization they already belong to is told so
    Given a recruiter "Kim" of the approved organization "Freight Co"
    And "Kim" is logged in
    When "Kim" looks up the organization "Freight Co"
    And "Kim" asks to join "Freight Co" as "HR manager", because "It is my company."
    Then "Kim" is told that it already belongs to "Freight Co"
    And the administrator has no request of "Kim" to join "Freight Co"
