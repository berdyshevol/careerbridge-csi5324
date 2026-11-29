# UC-10 extension 5c; not a minimum-scope item
@UC-10 @extension-5c
Feature: UC-10 Approve Recruiter/Organization Request

  Scenario: A request for a new organization that duplicates a registered one is approved as a membership in it, and the duplicate is discarded
    Given a recruiter "Lee" of a new organization "Freight Co" has registered and confirmed the work email
    And a recruiter "Kim" of a new organization "Freight Company" at the website of "Freight Co" has registered and confirmed the work email
    And the request of "Lee" for "Freight Co" has been approved
    And the administrator
    When the administrator logs in
    And the administrator selects the request of "Kim" for "Freight Company"
    Then the administrator is offered to approve the membership in the registered "Freight Co" instead
    When the administrator approves the membership in the registered "Freight Co" instead
    Then the administrator is back at the recruiter requests, without the request of "Kim" for "Freight Company"
    And "Freight Company" is not a registered organization
    And the name "Freight Company" is free for a new organization
    When the administrator logs out
    And "Kim" logs in
    And "Kim" views the organizations they recruit for
    Then "Freight Co" is listed as Active among the memberships of "Kim"
