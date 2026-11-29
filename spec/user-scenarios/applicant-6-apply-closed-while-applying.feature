# UC-04 extension 4a; minimum scope Applicant 6, meaningful errors
@UC-04 @extension-4a @scope-applicant-6 @meaningful-errors
Feature: UC-04 Apply for Job

  Scenario: A posting that closes while the applicant is confirming refuses the application
    Given a recruiter "Riley" with an active account
    And an open posting "Data Analyst"
    And an applicant "Sam" with a resume on file is logged in
    When "Sam" asks to apply to "Data Analyst"
    And "Riley" closes "Data Analyst" meanwhile
    And "Sam" confirms the application, knowing it cannot be edited
    Then "Sam" is told that "Data Analyst" no longer accepts applications
    And "Sam" has no application to "Data Analyst"
