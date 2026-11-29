# UC-04 extension 1c; minimum scope Applicant 6, meaningful errors
@UC-04 @extension-1c @scope-applicant-6 @meaningful-errors
Feature: UC-04 Apply for Job

  Scenario: A posting that closed after the applicant opened it no longer takes applications
    Given a recruiter "Riley" with an active account
    And an open posting "Data Analyst"
    And an applicant "Sam" with a resume on file is logged in
    When "Sam" views the details of "Data Analyst"
    And "Riley" closes "Data Analyst" meanwhile
    And "Sam" asks to apply to "Data Analyst"
    Then "Sam" is told that "Data Analyst" no longer accepts applications
    And "Sam" has no application to "Data Analyst"
