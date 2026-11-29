# UC-04 extension 3b; minimum scope Applicant 6
@UC-04 @extension-3b @scope-applicant-6
Feature: UC-04 Apply for Job

  Scenario: An applicant who cancels the application saves nothing and can still apply later
    Given an open posting "Data Analyst"
    And an applicant "Sam" with a resume on file is logged in
    When "Sam" asks to apply to "Data Analyst"
    And "Sam" cancels the application to "Data Analyst"
    Then "Sam" has no application to "Data Analyst"
    And "Sam" can still apply to "Data Analyst"
