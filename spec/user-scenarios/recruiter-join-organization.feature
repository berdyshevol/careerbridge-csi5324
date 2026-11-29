# UC-09 main success scenario, steps 1-8
@UC-09 @main-success-scenario
Feature: UC-09 Join Additional Organization

  Scenario: An approved recruiter asks to join another registered organization and the request waits for the administrator
    Given a recruiter "Kim" of the approved organization "Freight Co"
    And a recruiter "Ada" of the approved organization "Harbor Co"
    And "Kim" is logged in
    When "Kim" looks up the organization "Harbor Co"
    Then "Kim" is shown the website of "Harbor Co"
    And "Freight Co" is listed as Active among the memberships of "Kim"
    When "Kim" asks to join "Harbor Co" as "Contract recruiter", because "We share a hiring team."
    Then "Harbor Co" is listed as Pending among the memberships of "Kim"
    And the administrator has the request of "Kim" to join, as an additional organization, "Harbor Co" waiting for approval
