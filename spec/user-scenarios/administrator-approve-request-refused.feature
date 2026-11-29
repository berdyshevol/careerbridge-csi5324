# UC-10 special requirement: only the Administrator opens the approval queue; permissions by role
@UC-10 @permissions
Feature: UC-10 Approve Recruiter/Organization Request

  Scenario: A recruiter cannot see the recruiter requests
    Given a recruiter "Riley" with an active account
    And "Riley" is logged in
    When "Riley" asks to review the recruiter requests
    Then "Riley" is refused because only an administrator reviews recruiter requests
