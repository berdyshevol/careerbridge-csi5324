-- UC-14 extension 5c: the recruiter records who interviews, as one text, and the location may be a long
-- meeting link (FR-UC14.7). Written for PostgreSQL and H2 alike.
alter table interviews add column interviewers varchar(500);
alter table interviews alter column location set data type varchar(500);
-- CO-14.4: an outcome is Passed, Not passed or No-show. The sample data used to write the text Passed, which is
-- rewritten to the enum name before the check is added.
update interviews set outcome = 'PASSED' where outcome = 'Passed';
alter table interviews add constraint interviews_outcome_check check (outcome in ('PASSED','NOT_PASSED','NO_SHOW'));
