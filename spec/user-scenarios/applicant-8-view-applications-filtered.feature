# UC-05 extension 2b; minimum scope Applicant 8
@UC-05 @extension-2b @scope-applicant-8
Feature: UC-05 Track Application Status

  Scenario: An applicant lists only the active or only the terminal applications
    Given an open posting "Data Analyst"
    And an open posting "Data Engineer"
    And an applicant "Sam" has applied to "Data Analyst"
    And "Sam" has also applied to "Data Engineer"
    And "Sam" has withdrawn the application to "Data Analyst"
    And "Sam" is logged in
    When "Sam" asks to see only the active applications
    Then "Data Engineer" is listed with its organization, the date applied, the date of the last change and the stage Applied
    And "Data Analyst" is not listed
    When "Sam" asks to see only the terminal applications
    Then "Data Analyst" is listed with its organization, the date applied, the date of the last change and the stage Withdrawn
    And "Data Engineer" is not listed
