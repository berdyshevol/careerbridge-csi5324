# UC-04 extension 4c; minimum scope Applicant 6, meaningful errors
@UC-04 @extension-4c @scope-applicant-6 @meaningful-errors
Feature: UC-04 Apply for Job

  Scenario: An applicant who already applied to a posting is told the stage of that application and cannot apply again
    Given an open posting "Data Analyst"
    And an applicant "Sam" has applied to "Data Analyst"
    And "Sam" is logged in
    When "Sam" asks to apply to "Data Analyst"
    Then "Sam" is told of the application to "Data Analyst" at Applied, as a posting takes one application
    And the system takes no application from "Sam" to "Data Analyst"
    And "Sam" has an application to "Data Analyst" at Applied
