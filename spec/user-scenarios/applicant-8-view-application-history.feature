# UC-05 main success scenario, steps 3-5, and extension 5a; minimum scope Applicant 8, permissions by role
@UC-05 @main-success-scenario @extension-5a @scope-applicant-8 @permissions
Feature: UC-05 Track Application Status

  Scenario: An applicant sees the stages an application went through, without the recruiter's note, and is offered only to withdraw it
    Given a recruiter "Riley" with an active account
    And an open posting "Data Analyst" of the organization "Riley" acts for
    And an applicant "Sam" has applied to "Data Analyst"
    And "Riley" has moved the application of "Sam" to "Data Analyst" to Screening with the note "Strong SQL test."
    And "Sam" is logged in
    When "Sam" asks for the history of the application to "Data Analyst"
    Then "Sam" is shown the stages Applied, Screening, each with the date it was entered
    And "Sam" is shown nothing of the note "Strong SQL test."
    And "Sam" is offered to withdraw the application and never to edit it
