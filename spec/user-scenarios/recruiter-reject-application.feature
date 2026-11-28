# UC-14 extension 5a; minimum-scope item to confirm with Oleg
@UC-14 @extension @permissions
Feature: UC-14 Screen Applications

  Scenario: A recruiter rejects an application with a reason and a comment, and the applicant sees the reason and the comment
    Given a recruiter "Riley" with an active account
    And an open posting "Data Analyst" of the organization "Riley" acts for
    And an applicant "Sam" has applied to "Data Analyst"
    And "Riley" is logged in
    And "Riley" takes up the application of "Sam" to "Data Analyst"
    When "Riley" rejects the application with the reason "Another candidate was selected" and the comment "Thank you for your time."
    Then "Riley" is shown that the application is rejected
    And "Sam" is shown the application as rejected at Applied with the reason "Another candidate was selected" and the comment "Thank you for your time."
