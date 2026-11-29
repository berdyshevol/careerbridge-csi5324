# UC-06 main success scenario, steps 1-7; minimum scope Applicant 9
@UC-06 @main-success-scenario @scope-applicant-9
Feature: UC-06 Withdraw Application

  Scenario: An applicant withdraws an application with a reason, frees its slot and cannot apply to the posting again
    Given a recruiter "Riley" with an active account
    And an open posting "Data Analyst" of the organization "Riley" acts for
    And an applicant "Sam" has applied to "Data Analyst"
    And "Sam" is logged in
    When "Sam" asks to withdraw the application to "Data Analyst"
    Then "Sam" is shown "Data Analyst", its organization and the stage Applied, and told that withdrawing is final and the posting cannot be applied to again
    When "Sam" withdraws it, giving the reason "No longer interested"
    Then "Sam" is told the application is withdrawn, with 0 of 5 active applications
    And "Riley" still has the application of "Sam" to "Data Analyst", as withdrawn on a recorded date
    And "Sam" cannot apply to "Data Analyst" again, because a posting takes one application
