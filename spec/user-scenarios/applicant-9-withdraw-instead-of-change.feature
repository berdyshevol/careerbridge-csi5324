# UC-06 extension 1a; minimum scope Applicant 9
@UC-06 @extension-1a @scope-applicant-9
Feature: UC-06 Withdraw Application

  Scenario: An applicant who wants to change a submitted application is told it can only be withdrawn
    Given an open posting "Data Analyst"
    And an applicant "Sam" has applied to "Data Analyst"
    And "Sam" is logged in
    When "Sam" asks to change the application to "Data Analyst"
    Then "Sam" is told that a submitted application cannot be edited, only withdrawn
    And "Sam" is offered to withdraw the application and never to edit it
