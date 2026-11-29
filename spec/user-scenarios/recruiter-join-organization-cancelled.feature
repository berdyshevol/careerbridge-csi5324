# UC-09 extension *a
@UC-09 @extension-a
Feature: UC-09 Join Additional Organization

  Scenario: A recruiter cancels a pending request to join and it leaves the administrator's queue
    Given a recruiter "Kim" of the approved organization "Freight Co"
    And a recruiter "Ada" of the approved organization "Harbor Co"
    And "Kim" has asked to join "Harbor Co"
    And "Kim" is logged in
    When "Kim" cancels the request to join "Harbor Co"
    Then "Harbor Co" is not listed among the memberships of "Kim"
    And the administrator has no request of "Kim" to join "Harbor Co"
