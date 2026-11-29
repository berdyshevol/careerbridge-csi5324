# UC-04 extension 1a; minimum scope Applicant 6, authentication
@UC-04 @extension-1a @scope-applicant-6 @authentication
Feature: UC-04 Apply for Job

  Scenario: A visitor who asks to apply is asked to log in first, and after logging in comes back to the same posting
    Given an open posting "Data Analyst"
    And an applicant "Sam" with a resume on file
    And a visitor "Sam" who is not logged in
    When "Sam" asks to apply to "Data Analyst"
    Then "Sam" is asked to log in or register before applying
    When "Sam" logs in to apply
    Then "Sam" is back at "Data Analyst" and offered to apply
