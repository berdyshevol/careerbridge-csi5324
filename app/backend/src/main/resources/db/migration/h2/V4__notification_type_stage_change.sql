-- H2 only (tests and local runs): V1 gave the type column a check without STAGE_CHANGE, and H2 names that
-- check itself, so it cannot be dropped by name. Dropping the column drops the check with it; the column is
-- then written again with the full list, as postgresql/V4 does for a database that V1 never built.
alter table notifications add column type_new varchar(255);
update notifications set type_new = type;
alter table notifications drop column type;
alter table notifications alter column type_new rename to type;
alter table notifications alter column type set not null;
alter table notifications add constraint notifications_type_check check (type in ('EMAIL_VERIFICATION','PASSWORD_RESET','NEW_RECRUITER_REQUEST','MEMBERSHIP_REQUEST','REQUEST_CONFIRMATION','REQUEST_APPROVED','REQUEST_DENIED','INFORMATION_REQUESTED','STAGE_CHANGE'));
