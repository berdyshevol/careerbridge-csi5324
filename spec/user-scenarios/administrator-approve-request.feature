# UC-10 main success scenario, steps 1-8; not a minimum-scope item
@UC-10 @main-success-scenario
Feature: UC-10 Approve Recruiter/Organization Request

  Scenario: The administrator approves a new recruiter's request and the recruiter can recruit for the new organization
    Given a recruiter "Lee" of a new organization "Freight Co" has registered and confirmed the work email
    And a recruiter "Kim" of a new organization "Harbor Co" has registered and confirmed a work email at another domain
    And the administrator
    When the administrator logs in
    And the administrator opens the recruiter requests
    Then the request of "Lee" for a new organization "Freight Co" is listed with its submission date
    And the request of "Kim" for a new organization "Harbor Co" is listed with its submission date, flagged for closer review
    And the request of "Lee" for "Freight Co" is listed before the request of "Kim" for "Harbor Co"
    When the administrator selects the request of "Lee" for "Freight Co"
    Then the administrator is shown the work email, job title and memberships of "Lee" and the website of "Freight Co"
    When the administrator approves the request
    Then the administrator is back at the recruiter requests, without the request of "Lee" for "Freight Co"
    And "Freight Co" is a registered organization
    When the administrator logs out
    And "Lee" logs in
    Then "Lee" is logged in as a recruiter
    When "Lee" views the organizations they recruit for
    Then "Freight Co" is listed as Active among the memberships of "Lee"
