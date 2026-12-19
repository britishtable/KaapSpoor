-- A link emailed to someone who forgot their password. Only the hash of its token is kept.
create table password_reset (
    id         uuid primary key,
    user_id    uuid not null references app_user (id),
    token_hash bytea not null unique,
    expires_at timestamptz not null,
    created_at timestamptz not null
);
create index password_reset_user_id_idx on password_reset (user_id);
