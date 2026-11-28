# UC-14 main success scenario, steps 5-7; minimum-scope item to confirm with Oleg
@UC-14 @main-success-scenario @permissions
Feature: UC-14 Screen Applications

  Scenario: A recruiter moves an application to the next stage with a note, and the applicant sees the new stage but not the note
    Given a recruiter "Riley" with an active account
    And an open posting "Data Analyst" of the organization "Riley" acts for
    And an applicant "Sam" has applied to "Data Analyst"
    And "Riley" is logged in
    And "Riley" takes up the application of "Sam" to "Data Analyst"
    When "Riley" moves the application to Screening with the note "Strong SQL test."
    Then "Riley" is shown that the application is at Screening
    And "Riley" is shown the note "Strong SQL test." on the stage change
    And "Sam" is shown the application at Screening and nothing of the note "Strong SQL test."
