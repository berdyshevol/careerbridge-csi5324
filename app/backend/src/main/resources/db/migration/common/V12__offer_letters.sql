-- SCRUM-312: the Offer Letter of UC-15 is a PDF in its own table, at most one per offer, and it goes with its offer. offers.offer_letter_file_name
-- stays, unused, for one release: the live database has not been checked for values in it (the service never wrote it).
create sequence offer_letters_seq start with 1 increment by 50;

create table offer_letters (
    file_size bigint not null,
    offer_id bigint not null unique,
    offer_letter_id bigint not null,
    content bytea not null,
    file_name varchar(255) not null,
    primary key (offer_letter_id),
    constraint fk_offer_letters_offer foreign key (offer_id) references offers (offer_id) on delete cascade
);
