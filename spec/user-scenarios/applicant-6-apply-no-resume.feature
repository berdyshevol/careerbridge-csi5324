# UC-04 extension 2a; minimum scope Applicant 6 and 7
@UC-04 @extension-2a @scope-applicant-6 @scope-applicant-7
Feature: UC-04 Apply for Job

  Scenario: An applicant with no resume is sent to add one and then applies to the same posting
    Given an open posting "Data Analyst"
    And an applicant "Sam" is registered and logged in
    When "Sam" asks to apply to "Data Analyst"
    Then "Sam" is told that a resume is required to apply
    When "Sam" adds a resume and comes back to applying to "Data Analyst"
    Then "Sam" is shown "Data Analyst", the contact details, the resume on file and 0 of 5 active applications
    When "Sam" confirms the application, knowing it cannot be edited
    Then "Sam" is told the application is submitted, with 1 of 5 active applications
