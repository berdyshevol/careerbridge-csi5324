-- PostgreSQL only. UC-15: the checks on notifications.type and audit_entries.action are written again with the
-- new values, as V7 did for INTERVIEW_DETAILS. H2 has its own h2/V9.
alter table notifications drop constraint if exists notifications_type_check;
alter table notifications add constraint notifications_type_check check (type in ('EMAIL_VERIFICATION','PASSWORD_RESET','NEW_RECRUITER_REQUEST','MEMBERSHIP_REQUEST','REQUEST_CONFIRMATION','REQUEST_APPROVED','REQUEST_DENIED','INFORMATION_REQUESTED','STAGE_CHANGE','REJECTION','INTERVIEW_DETAILS','OFFER','OFFER_REVISED'));
alter table audit_entries drop constraint if exists audit_entries_action_check;
alter table audit_entries add constraint audit_entries_action_check check (action in ('VIEW_POSTING','REVIEW_APPLICATION','DOWNLOAD_RESUME','ADVANCE','REJECT','RECORD_INTERVIEW','RECORD_OUTCOME','START_OFFER','EXTEND_OFFER','REVISE_OFFER'));
