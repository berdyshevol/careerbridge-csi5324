# UC-14 extension 5c; minimum-scope item to confirm with Oleg
@UC-14 @extension
Feature: UC-14 Screen Applications

  Scenario: A recruiter records an interview, and the applicant sees when and where but never the outcome
    Given a recruiter "Riley" with an active account
    And an open posting "Data Analyst" of the organization "Riley" acts for
    And an applicant "Sam" has applied to "Data Analyst"
    And the application of "Sam" to "Data Analyst" is at the Interview stage
    And "Riley" is logged in
    And "Riley" takes up the application of "Sam" to "Data Analyst"
    When "Riley" records an interview with the format "Video call" and the location "meet.example.com/sam"
    And "Riley" records the outcome "Passed" with the notes "Strong SQL test."
    Then "Riley" is shown the interview with the outcome "Passed"
    And "Sam" is shown the interview with the format "Video call" and the location "meet.example.com/sam"
    And "Sam" is not shown the outcome or the notes
