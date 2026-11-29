# UC-05 extension 4c; minimum scope Applicant 8
@UC-05 @extension-4c @scope-applicant-8
Feature: UC-05 Track Application Status

  Scenario: A withdrawn application shows the date it was withdrawn and offers no further action
    Given an open posting "Data Analyst"
    And an applicant "Sam" has applied to "Data Analyst"
    And "Sam" has withdrawn the application to "Data Analyst"
    And "Sam" is logged in
    When "Sam" asks for the history of the application to "Data Analyst"
    Then "Sam" is shown the date the application was withdrawn
    And "Sam" is offered no further action on the application
