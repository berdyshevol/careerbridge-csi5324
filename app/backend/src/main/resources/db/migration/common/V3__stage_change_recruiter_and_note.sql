-- UC-14 step 6: a stage change records the recruiter and an optional internal note (FR-UC14.3, NFR-UC14.4)
alter table application_status_history add column recruiter_id bigint;
alter table application_status_history add column note varchar(1000);
alter table application_status_history add constraint application_status_history_recruiter_fk
    foreign key (recruiter_id) references recruiter (user_id);
