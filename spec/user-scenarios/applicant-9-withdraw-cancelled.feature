# UC-06 extension 3a; minimum scope Applicant 9
@UC-06 @extension-3a @scope-applicant-9
Feature: UC-06 Withdraw Application

  Scenario: An applicant who goes back from withdrawing keeps the application as it was
    Given an open posting "Data Analyst"
    And an applicant "Sam" has applied to "Data Analyst"
    And "Sam" is logged in
    When "Sam" asks to withdraw the application to "Data Analyst"
    And "Sam" goes back without withdrawing
    Then "Sam" has an application to "Data Analyst" at Applied
    And "Sam" is offered to withdraw the application and never to edit it
