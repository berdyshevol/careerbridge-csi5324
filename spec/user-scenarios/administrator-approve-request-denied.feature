# UC-10 extension 5a; not a minimum-scope item
@UC-10 @extension-5a
Feature: UC-10 Approve Recruiter/Organization Request

  Scenario: The administrator denies a request with a reason, and the account and the organization stay inactive
    Given a recruiter "Lee" of a new organization "Freight Co" has registered and confirmed the work email
    And the administrator
    When the administrator logs in
    And the administrator selects the request of "Lee" for "Freight Co"
    And the administrator denies the request without a reason
    Then the administrator is told that a reason is required
    And the administrator has the request of "Lee" for a new organization "Freight Co" waiting for approval
    When the administrator denies the request with the reason "We could not confirm the website."
    Then the administrator is back at the recruiter requests, without the request of "Lee" for "Freight Co"
    And "Freight Co" is not a registered organization
    When the administrator logs out
    And "Lee" tries to log in
    Then "Lee" is told that the request was denied because "We could not confirm the website."
