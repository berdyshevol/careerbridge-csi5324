# UC-03 extension 5a
@UC-03 @extension-5a
Feature: UC-03 Update Applicant Profile

  Scenario: An applicant deletes the resume on file and then cannot apply without one
    Given an open posting "Data Analyst"
    And an applicant "Pat" with a resume on file is logged in
    When "Pat" deletes the resume on file
    Then "Pat" sees that no resume is on file
    When "Pat" asks to apply to "Data Analyst"
    Then "Pat" is told that a resume is required to apply
