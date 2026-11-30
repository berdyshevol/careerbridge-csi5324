-- SCRUM-291: the outcome REFUSED. The check on audit_entries.outcome is unnamed in V8 and its generated name differs
-- between H2 and PostgreSQL, so the table is made again with the wider check and its rows copied. Only the outcome
-- check changes: the action check is the one V9 left, with the offer actions of UC-15.
create table audit_entries_v10 (
    audit_entry_id bigint not null,
    recruiter_id bigint not null,
    organization_id bigint,
    occurred_at timestamp(6) with time zone not null,
    action varchar(255) not null check ((action in ('VIEW_POSTING','REVIEW_APPLICATION','DOWNLOAD_RESUME','ADVANCE','REJECT','RECORD_INTERVIEW','RECORD_OUTCOME','START_OFFER','EXTEND_OFFER','REVISE_OFFER'))),
    outcome varchar(255) not null check ((outcome in ('DONE','NOT_FOUND','STALE_STAGE','REFUSED'))),
    target_type varchar(255) not null check ((target_type in ('POSTING','APPLICATION'))),
    target_id bigint not null,
    detail varchar(500),
    primary key (audit_entry_id)
);

insert into audit_entries_v10
select audit_entry_id, recruiter_id, organization_id, occurred_at, action, outcome, target_type, target_id, detail
from audit_entries;

drop table audit_entries;

alter table audit_entries_v10 rename to audit_entries;

alter table if exists audit_entries
   add constraint audit_entries_recruiter_fk
   foreign key (recruiter_id)
   references recruiter;

alter table if exists audit_entries
   add constraint audit_entries_organization_fk
   foreign key (organization_id)
   references organizations;
