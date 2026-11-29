-- PostgreSQL only. The check on the type column is written again with REJECTION, as V4 did for STAGE_CHANGE.
-- H2 has its own h2/V5.
alter table notifications drop constraint if exists notifications_type_check;
alter table notifications add constraint notifications_type_check check (type in ('EMAIL_VERIFICATION','PASSWORD_RESET','NEW_RECRUITER_REQUEST','MEMBERSHIP_REQUEST','REQUEST_CONFIRMATION','REQUEST_APPROVED','REQUEST_DENIED','INFORMATION_REQUESTED','STAGE_CHANGE','REJECTION'));
