-- SCRUM-286: the time of a stage change (NFR-UC14.4), beside entry_date. Null for the entries made before it was kept:
-- their time was never recorded, and a guessed one would look like a fact.
alter table application_status_history add column changed_at timestamp(6) with time zone;
