-- PostgreSQL only: H2 and a fresh PostgreSQL are built from V1, whose check already lists STAGE_CHANGE.
-- A database that V1 never built (Neon) still has the old list, so the check is written again, as V2 does.
alter table notifications drop constraint if exists notifications_type_check;
alter table notifications add constraint notifications_type_check check (type in ('EMAIL_VERIFICATION','PASSWORD_RESET','NEW_RECRUITER_REQUEST','MEMBERSHIP_REQUEST','REQUEST_CONFIRMATION','REQUEST_APPROVED','REQUEST_DENIED','INFORMATION_REQUESTED','STAGE_CHANGE'));
