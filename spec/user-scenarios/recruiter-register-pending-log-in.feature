# UC-08 extension *a; permissions by role, authentication
@UC-08 @extension-a @permissions @authentication
Feature: UC-08 Register Recruiter and Organization

  Scenario: A recruiter whose request is not approved yet is told where it stands and gets no recruiter session
    Given a recruiter "Lee" of a new organization "Freight Co" has registered and confirmed the work email
    When "Lee" tries to log in before the request is approved
    Then "Lee" is told that the request is under review and recruiter functions wait for its approval
    And nobody is logged in
