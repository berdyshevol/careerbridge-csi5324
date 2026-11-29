# UC-14 extension 6a; minimum-scope item to confirm with Oleg
@UC-14 @extension
Feature: UC-14 Screen Applications

  Scenario: An application is not rejected if a colleague moved it since the recruiter opened it
    Given a recruiter "Riley" with an active account
    And a recruiter "Casey" of the same organization with an active account
    And an open posting "Data Analyst" of the organization "Riley" acts for
    And an applicant "Sam" has applied to "Data Analyst"
    And "Riley" is logged in
    And "Riley" takes up the application of "Sam" to "Data Analyst"
    And "Casey" moves the application of "Sam" to Screening
    When "Riley" rejects the application with the reason "Other"
    Then "Riley" is shown that the application is at Screening and was not rejected
