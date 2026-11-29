# UC-05 extension 2a; minimum scope Applicant 8, meaningful errors
@UC-05 @extension-2a @scope-applicant-8 @meaningful-errors
Feature: UC-05 Track Application Status

  Scenario: An applicant with no applications is told so and sent to the job postings
    Given an applicant "Sam" is registered and logged in
    When "Sam" asks to see the applications
    Then "Sam" is told that there are no applications yet
    And "Sam" is offered to search the job postings
