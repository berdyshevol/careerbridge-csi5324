# UC-14 extension 5d; minimum-scope item to confirm with Oleg
@UC-14 @extension-5d
Feature: UC-14 Screen Applications

  Scenario: Several applications are moved together and the one a colleague moved first is reported
    Given a recruiter "Riley" with an active account
    And a recruiter "Casey" of the same organization with an active account
    And an open posting "Data Analyst" of the organization "Riley" acts for
    And an applicant "Sam" has applied to "Data Analyst"
    And an applicant "Jo" has applied to "Data Analyst"
    And "Riley" is logged in
    And "Riley" has the applicants of "Data Analyst" in view
    And "Casey" moves the application of "Jo" to Screening
    When "Riley" moves the applications of "Sam" and "Jo" together to Screening
    Then "Riley" is told that the application of "Jo" could not be moved
    And "Sam" is shown the application at Screening
    And "Jo" is shown the application at Screening
