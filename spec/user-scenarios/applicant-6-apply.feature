# UC-04 main success scenario, steps 1-7; minimum scope Applicant 6
@UC-04 @main-success-scenario @scope-applicant-6
Feature: UC-04 Apply for Job

  Scenario: An applicant applies to an open posting with the resume on file and is told how many applications are active
    Given an open posting "Data Analyst"
    And an applicant "Sam" with a resume on file is logged in
    When "Sam" asks to apply to "Data Analyst"
    Then "Sam" is shown "Data Analyst", the contact details, the resume on file and 0 of 5 active applications
    When "Sam" confirms the application, knowing it cannot be edited
    Then "Sam" is told the application is submitted, with 1 of 5 active applications
    And "Sam" has an application to "Data Analyst" at Applied
