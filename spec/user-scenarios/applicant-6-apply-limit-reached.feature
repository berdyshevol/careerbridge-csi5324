# UC-04 extension 2b; minimum scope Applicant 6, meaningful errors
@UC-04 @extension-2b @scope-applicant-6 @meaningful-errors
Feature: UC-04 Apply for Job

  Scenario: An applicant with 5 active applications cannot apply to another and is shown how a slot frees up
    Given an applicant "Sam" with a resume on file is logged in
    And "Sam" has 5 active applications
    And an open posting "Data Analyst"
    When "Sam" asks to apply to "Data Analyst"
    Then "Sam" is told that 5 applications is the most at once and that a slot frees up when one is withdrawn or ends
    And "Sam" is shown the 5 active applications
    And the system takes no application from "Sam" to "Data Analyst"
    And "Sam" has no application to "Data Analyst"
