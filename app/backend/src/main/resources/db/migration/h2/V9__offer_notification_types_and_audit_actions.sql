-- H2 only (tests and local runs): UC-15 adds the notification types Offer and Offer revised and the audit actions
-- of the offer. H2 names the checks itself, so they cannot be dropped by name: each column is dropped with its
-- check and written again with the full list, as h2/V7 does.
alter table notifications add column type_new varchar(255);
update notifications set type_new = type;
alter table notifications drop column type;
alter table notifications alter column type_new rename to type;
alter table notifications alter column type set not null;
alter table notifications add constraint notifications_type_check check (type in ('EMAIL_VERIFICATION','PASSWORD_RESET','NEW_RECRUITER_REQUEST','MEMBERSHIP_REQUEST','REQUEST_CONFIRMATION','REQUEST_APPROVED','REQUEST_DENIED','INFORMATION_REQUESTED','STAGE_CHANGE','REJECTION','INTERVIEW_DETAILS','OFFER','OFFER_REVISED'));

alter table audit_entries add column action_new varchar(255);
update audit_entries set action_new = action;
alter table audit_entries drop column action;
alter table audit_entries alter column action_new rename to action;
alter table audit_entries alter column action set not null;
alter table audit_entries add constraint audit_entries_action_check check (action in ('VIEW_POSTING','REVIEW_APPLICATION','DOWNLOAD_RESUME','ADVANCE','REJECT','RECORD_INTERVIEW','RECORD_OUTCOME','START_OFFER','EXTEND_OFFER','REVISE_OFFER'));
