# UC-04 extension 4b; minimum scope Applicant 6, meaningful errors
@UC-04 @extension-4b @scope-applicant-6 @meaningful-errors
Feature: UC-04 Apply for Job

  Scenario: An application that becomes the sixth while the applicant is confirming is refused
    Given an applicant "Sam" with a resume on file is logged in
    And "Sam" has 4 active applications
    And an open posting "Data Analyst"
    And an open posting "Data Engineer"
    When "Sam" asks to apply to "Data Analyst"
    And "Sam" applies to "Data Engineer" meanwhile
    And "Sam" confirms the application, knowing it cannot be edited
    Then "Sam" is told that 5 applications is the most at once and that a slot frees up when one is withdrawn or ends
    And "Sam" has no application to "Data Analyst"
