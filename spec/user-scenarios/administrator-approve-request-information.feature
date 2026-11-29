# UC-10 extension 5b; not a minimum-scope item
@UC-10 @extension-5b
Feature: UC-10 Approve Recruiter/Organization Request

  Scenario: The administrator asks for more information and the request stays waiting, marked as information requested
    Given a recruiter "Lee" of a new organization "Freight Co" has registered and confirmed the work email
    And the administrator
    When the administrator logs in
    And the administrator selects the request of "Lee" for "Freight Co"
    And the administrator asks for more information: "Which office do you recruit for?"
    Then the request of "Lee" for "Freight Co" is still waiting, marked as information requested
    And "Freight Co" is not a registered organization
    When the administrator logs out
    And "Lee" tries to log in
    Then "Lee" is told that the administrator asks "Which office do you recruit for?"
