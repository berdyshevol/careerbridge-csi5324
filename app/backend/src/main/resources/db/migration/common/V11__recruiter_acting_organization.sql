-- SCRUM-197: the organization a recruiter chose to act for (FR-UC14.11). Null until they choose.
alter table recruiter add column acting_organization_id bigint;

alter table recruiter
    add constraint fk_recruiter_acting_organization
    foreign key (acting_organization_id) references organizations;
