create table public.calls (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations on delete cascade,
  caller_id uuid not null default auth.uid() references public.profiles on delete cascade,
  callee_id uuid not null references public.profiles on delete cascade,
  status text not null default 'ringing' check (status in ('ringing','active','ended','declined','missed','busy')),
  created_at timestamptz not null default now(),
  answered_at timestamptz,
  ended_at timestamptz,
  check (caller_id <> callee_id)
);
create index calls_conversation_idx on public.calls (conversation_id);
create index calls_caller_idx on public.calls (caller_id);
create index calls_callee_idx on public.calls (callee_id, created_at desc);

revoke all on public.calls from anon, authenticated;
grant select on public.calls to authenticated;
grant insert (conversation_id, callee_id) on public.calls to authenticated;
grant update (status, answered_at, ended_at) on public.calls to authenticated;
grant all on public.calls to service_role;

alter table public.calls enable row level security;

create policy calls_read on public.calls for select to authenticated
  using (auth.uid() in (caller_id, callee_id));
create policy calls_start on public.calls for insert to authenticated
  with check (
    caller_id = auth.uid() and status = 'ringing'
    and exists (
      select 1 from public.conversations c
      where c.id = conversation_id
        and auth.uid() in (c.user_a, c.user_b)
        and callee_id in (c.user_a, c.user_b)
        and callee_id <> auth.uid()
        and not public.blocked_between(c.user_a, c.user_b)
    )
  );
create policy calls_change on public.calls for update to authenticated
  using (auth.uid() in (caller_id, callee_id))
  with check (auth.uid() in (caller_id, callee_id));

alter publication supabase_realtime add table public.calls;