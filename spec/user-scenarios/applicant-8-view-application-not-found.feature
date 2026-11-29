# UC-05 extension *a, the answer "not found"; minimum scope Applicant 8, permissions by role
@UC-05 @extension-a @scope-applicant-8 @permissions
Feature: UC-05 Track Application Status

  Scenario: An application of another applicant is reported as not found and nothing of it is shown
    Given an open posting "Data Analyst"
    And an applicant "Pat" has applied to "Data Analyst"
    And an applicant "Sam" is registered and logged in
    When "Sam" asks for the application of "Pat" to "Data Analyst"
    Then "Sam" is told that the application was not found
    And "Sam" is shown nothing about "Pat"
    And "Sam" is shown nothing about the application of "Pat" to "Data Analyst"
