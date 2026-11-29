# UC-04 extension 1b; minimum scope Applicant 6, permissions by role
@UC-04 @extension-1b @scope-applicant-6 @permissions
Feature: UC-04 Apply for Job

  Scenario: A recruiter who asks to apply is told that only applicants apply, and the system takes no application from them
    Given an open posting "Data Analyst"
    And a recruiter "Riley" with an active account
    And "Riley" is logged in
    When "Riley" asks to apply to "Data Analyst"
    Then "Riley" is told that only applicant accounts can apply
    And the system takes no application from "Riley" to "Data Analyst"
