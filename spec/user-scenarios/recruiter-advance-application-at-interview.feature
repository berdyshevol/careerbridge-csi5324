# UC-14 extension 5b: the pipeline is fixed; minimum-scope item to confirm with Oleg
@UC-14 @extension-b @permissions
Feature: UC-14 Screen Applications

  Scenario: An application at Interview is not offered a move to another stage, because its next step is an offer or a rejection
    Given a recruiter "Riley" with an active account
    And an open posting "Data Analyst" of the organization "Riley" acts for
    And an applicant "Sam" has applied to "Data Analyst"
    And the application of "Sam" to "Data Analyst" has reached Interview
    And "Riley" is logged in
    When "Riley" takes up the application of "Sam" to "Data Analyst"
    Then "Riley" is offered no move to another stage
