-- The location may be a long meeting link
alter table interviews add column interviewers varchar(500);
alter table interviews alter column location set data type varchar(500);
-- The sample data wrote the text Passed; the check below would refuse it
update interviews set outcome = 'PASSED' where outcome = 'Passed';
alter table interviews add constraint interviews_outcome_check check (outcome in ('PASSED','NOT_PASSED','NO_SHOW'));
