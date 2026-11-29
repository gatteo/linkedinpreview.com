-- Immutable, minimal privacy intake. No content, email, tokens, or deletion authority.
create table public.privacy_requests (
    reference uuid primary key default gen_random_uuid(),
    user_id uuid not null unique references auth.users(id),
    is_anonymous boolean not null,
    request_version text not null default 'current_session_privacy_review_v1'
        check (request_version = 'current_session_privacy_review_v1'),
    created_at timestamptz not null default now()
);

alter table public.privacy_requests enable row level security;
revoke all on table public.privacy_requests from public, anon, authenticated;
grant select on table public.privacy_requests to service_role;

create function public.record_privacy_request()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
    session_user_id uuid := auth.uid();
    session_is_anonymous boolean;
    support_reference uuid;
begin
    if session_user_id is null then
        raise exception 'authentication required' using errcode = '28000';
    end if;

    select u.is_anonymous into session_is_anonymous
    from auth.users u where u.id = session_user_id;
    if session_is_anonymous is null then
        raise exception 'authenticated identity unavailable' using errcode = '28000';
    end if;

    -- One immutable row per identity bounds persistent per-user intake and deduplicates retries.
    insert into public.privacy_requests (user_id, is_anonymous)
    values (session_user_id, session_is_anonymous)
    on conflict (user_id) do nothing;

    select r.reference into support_reference
    from public.privacy_requests r where r.user_id = session_user_id;
    return support_reference;
end;
$$;

revoke all on function public.record_privacy_request() from public, anon;
grant execute on function public.record_privacy_request() to authenticated;
