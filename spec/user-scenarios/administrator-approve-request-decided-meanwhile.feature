# UC-10 extension 6a; not a minimum-scope item
@UC-10 @extension-6a
Feature: UC-10 Approve Recruiter/Organization Request

  Scenario: A request decided in another session after the administrator selected it is not decided again
    Given a recruiter "Lee" of a new organization "Freight Co" has registered and confirmed the work email
    And the administrator
    When the administrator logs in
    And the administrator selects the request of "Lee" for "Freight Co"
    And the request of "Lee" for "Freight Co" has been approved in another session
    And the administrator approves the request
    Then the administrator is told that the request is already approved and nothing changes
