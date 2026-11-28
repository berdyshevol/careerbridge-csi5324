-- PostgreSQL only. A database that V1 built has a check without STAGE_CHANGE, and so does one that Hibernate
-- built before Flyway (Neon), so the check is written again, as V2 does. H2 has its own h2/V4.
alter table notifications drop constraint if exists notifications_type_check;
alter table notifications add constraint notifications_type_check check (type in ('EMAIL_VERIFICATION','PASSWORD_RESET','NEW_RECRUITER_REQUEST','MEMBERSHIP_REQUEST','REQUEST_CONFIRMATION','REQUEST_APPROVED','REQUEST_DENIED','INFORMATION_REQUESTED','STAGE_CHANGE'));
