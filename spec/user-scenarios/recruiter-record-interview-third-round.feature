# UC-14 extension 5c, A13
@UC-14 @extension
Feature: UC-14 Screen Applications

  Scenario: A recruiter cannot record a third interview round
    Given a recruiter "Riley" with an active account
    And an open posting "Data Analyst" of the organization "Riley" acts for
    And an applicant "Sam" has applied to "Data Analyst"
    And the application of "Sam" to "Data Analyst" is at the Interview stage
    And "Riley" is logged in
    And "Riley" takes up the application of "Sam" to "Data Analyst"
    And "Riley" has recorded two interviews
    Then "Riley" is not offered another interview to record
