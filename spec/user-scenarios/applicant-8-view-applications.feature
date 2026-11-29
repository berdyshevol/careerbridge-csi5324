# UC-05 main success scenario, steps 1-2; minimum scope Applicant 8
@UC-05 @main-success-scenario @scope-applicant-8
Feature: UC-05 Track Application Status

  Scenario: An applicant sees every application, active ones first, with the count of active applications in use
    Given an open posting "Data Analyst"
    And an open posting "Data Engineer"
    And an applicant "Sam" has applied to "Data Analyst"
    And "Sam" has also applied to "Data Engineer"
    And "Sam" has withdrawn the application to "Data Engineer"
    And "Sam" is logged in
    When "Sam" asks to see the applications
    Then "Sam" is shown 1 of 5 active applications in use
    And "Data Analyst" is listed before "Data Engineer"
    And "Data Analyst" is listed with its organization, the date applied, the date of the last change and the stage Applied
    And "Data Engineer" is listed with its organization, the date applied, the date of the last change and the stage Withdrawn
