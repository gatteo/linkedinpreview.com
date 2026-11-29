-- Run only in an isolated disposable PostgreSQL database, never Supabase production.
\set ON_ERROR_STOP on
begin;
create role anon;
create role authenticated;
create role service_role;
create schema auth;
create table auth.users (id uuid primary key, is_anonymous boolean not null);
create function auth.uid() returns uuid language sql stable as
$$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to authenticated, anon;
grant execute on function auth.uid() to authenticated, anon;
insert into auth.users values
('11111111-1111-4111-8111-111111111111', true),
('22222222-2222-4222-8222-222222222222', false);
\ir ../supabase/migrations/032_privacy_requests.sql
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
select public.record_privacy_request() as first_reference \gset
select public.record_privacy_request() = :'first_reference'::uuid as deduplicated \gset
\if :deduplicated
\else
\quit 1
\endif
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
select public.record_privacy_request() <> :'first_reference'::uuid as separated \gset
\if :separated
\else
\quit 1
\endif
-- Direct table reads/writes and identity-bearing RPC signatures are denied.
do $$ begin
    begin perform * from public.privacy_requests; raise exception 'unexpected select';
    exception when insufficient_privilege then null; end;
    begin insert into public.privacy_requests (user_id, is_anonymous)
        values ('11111111-1111-4111-8111-111111111111', false); raise exception 'unexpected insert';
    exception when insufficient_privilege then null; end;
    begin perform public.record_privacy_request('11111111-1111-4111-8111-111111111111'::uuid);
        raise exception 'unexpected identity argument';
    exception when undefined_function then null; end;
end $$;
select set_config('request.jwt.claim.sub', '', true);
do $$ begin
    begin perform public.record_privacy_request(); raise exception 'unexpected unauthenticated success';
    exception when invalid_authorization_specification then null; end;
end $$;
set local role anon;
do $$ begin
    begin perform public.record_privacy_request(); raise exception 'unexpected anon role success';
    exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ begin
    if (select count(*) from public.privacy_requests) <> 2 then raise exception 'wrong row count'; end if;
    if not exists (select from public.privacy_requests where user_id = '11111111-1111-4111-8111-111111111111'
        and is_anonymous and request_version = 'current_session_privacy_review_v1') then raise exception 'guest binding'; end if;
    if not exists (select from public.privacy_requests where user_id = '22222222-2222-4222-8222-222222222222'
        and not is_anonymous) then raise exception 'registered binding'; end if;
    if (select count(*) from auth.users) <> 2 then raise exception 'auth mutation'; end if;
    if has_function_privilege('anon', 'public.record_privacy_request()', 'execute') then raise exception 'anon grant'; end if;
end $$;
select 'PASS: session binding, immutable retry, isolated identities, no identity argument, unauthenticated denial, RLS/grants' as result;
rollback;
