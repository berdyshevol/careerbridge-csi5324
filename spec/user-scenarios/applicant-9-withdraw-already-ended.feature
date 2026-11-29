# UC-06 extension 4b, the application withdrawn in another session; minimum scope Applicant 9, meaningful errors
@UC-06 @extension-4b @scope-applicant-9 @meaningful-errors
Feature: UC-06 Withdraw Application

  Scenario: An application withdrawn in another session while the applicant was confirming is reported as withdrawn and not changed again
    Given an open posting "Data Analyst"
    And an applicant "Sam" has applied to "Data Analyst"
    And "Sam" is logged in
    When "Sam" asks to withdraw the application to "Data Analyst"
    And "Sam" has withdrawn the application to "Data Analyst" in another session
    And "Sam" withdraws it, giving the reason "Other"
    Then "Sam" is told that the application is already Withdrawn and can no longer be withdrawn
    And the application of "Sam" to "Data Analyst" was withdrawn only once
