-- UC-14: the recruiter audit log (NFR-UC14.4, FR-UC14.9, ADR-0017). One table for every database: the enum checks
-- are written in create table, as V1 does, so H2 and PostgreSQL get the same ones.
create sequence audit_entries_seq start with 1 increment by 50;

create table audit_entries (
    audit_entry_id bigint not null,
    recruiter_id bigint not null,
    organization_id bigint,
    occurred_at timestamp(6) with time zone not null,
    action varchar(255) not null check ((action in ('VIEW_POSTING','REVIEW_APPLICATION','DOWNLOAD_RESUME','ADVANCE','REJECT','RECORD_INTERVIEW','RECORD_OUTCOME'))),
    outcome varchar(255) not null check ((outcome in ('DONE','NOT_FOUND','STALE_STAGE'))),
    target_type varchar(255) not null check ((target_type in ('POSTING','APPLICATION'))),
    target_id bigint not null,
    detail varchar(500),
    primary key (audit_entry_id)
);

alter table if exists audit_entries
   add constraint audit_entries_recruiter_fk
   foreign key (recruiter_id)
   references recruiter;

alter table if exists audit_entries
   add constraint audit_entries_organization_fk
   foreign key (organization_id)
   references organizations;
