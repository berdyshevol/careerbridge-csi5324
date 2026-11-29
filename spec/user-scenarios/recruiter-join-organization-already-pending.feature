# UC-09 extension 6b; meaningful errors
@UC-09 @extension-6b @meaningful-errors
Feature: UC-09 Join Additional Organization

  Scenario: A second request to join an organization shows the pending one and creates nothing new
    Given a recruiter "Kim" of the approved organization "Freight Co"
    And a recruiter "Ada" of the approved organization "Harbor Co"
    And "Kim" has asked to join "Harbor Co"
    And "Kim" is logged in
    When "Kim" looks up the organization "Harbor Co"
    And "Kim" asks to join "Harbor Co" as "Contract recruiter", because "We share a hiring team."
    Then "Kim" is told that a request to join "Harbor Co" is already pending
    And the administrator has the request of "Kim" to join, as an additional organization, "Harbor Co" waiting for approval
