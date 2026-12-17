create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 40),
  owner_id uuid references public.profiles on delete set null,
  created_at timestamptz not null default now()
);
create index groups_owner_idx on public.groups (owner_id);

create table public.group_members (
  group_id uuid not null references public.groups on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index group_members_user_idx on public.group_members (user_id, group_id);

create table public.group_calls (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups on delete cascade,
  started_by uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  alive_at timestamptz not null default now(),
  ended_at timestamptz
);
create index group_calls_group_idx on public.group_calls (group_id, created_at desc);
create index group_calls_starter_idx on public.group_calls (started_by);

revoke all on public.groups, public.group_members, public.group_calls from anon, authenticated;
grant select on public.groups, public.group_members, public.group_calls to authenticated;
grant update (name) on public.groups to authenticated;
grant all on public.groups, public.group_members, public.group_calls to service_role;

alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.group_calls enable row level security;

create function public.user_group_ids() returns setof uuid
language sql stable security definer set search_path = public
as $$ select group_id from group_members where user_id = auth.uid() $$;
revoke execute on function public.user_group_ids() from public, anon;
grant execute on function public.user_group_ids() to authenticated, service_role;

create policy groups_read on public.groups for select to authenticated
  using (id in (select public.user_group_ids()));
create policy groups_rename on public.groups for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy group_members_read on public.group_members for select to authenticated
  using (group_id in (select public.user_group_ids()));
create policy group_calls_read on public.group_calls for select to authenticated
  using (group_id in (select public.user_group_ids()));

-- messages can belong to a group
alter table public.messages add column group_id uuid references public.groups on delete cascade;
create index messages_group_idx on public.messages (group_id, id desc) where group_id is not null;
alter table public.messages drop constraint one_scope;
alter table public.messages add constraint one_scope check (num_nonnulls(conversation_id, channel_id, group_id) = 1);
grant insert (group_id) on public.messages to authenticated;

alter policy read_messages on public.messages using (
  ((conversation_id is not null) and exists (select 1 from public.conversations c where c.id = messages.conversation_id and (auth.uid() = c.user_a or auth.uid() = c.user_b)))
  or ((channel_id is not null) and exists (select 1 from public.channels ch where ch.id = messages.channel_id and public.is_member(ch.space_id)))
  or ((group_id is not null) and group_id in (select public.user_group_ids()))
);
alter policy send_messages on public.messages with check (
  sender_id = auth.uid() and (
    ((conversation_id is not null) and exists (select 1 from public.conversations c where c.id = messages.conversation_id and (auth.uid() = c.user_a or auth.uid() = c.user_b) and not public.blocked_between(c.user_a, c.user_b)))
    or ((channel_id is not null) and exists (select 1 from public.channels ch where ch.id = messages.channel_id and public.has_perm(ch.space_id, 'send_messages') and (jsonb_array_length(messages.attachments) = 0 or public.has_perm(ch.space_id, 'attach_files'))))
    or ((group_id is not null) and group_id in (select public.user_group_ids()))
  )
);

create or replace function public.can_read_scope(scope text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare sid uuid := scope::uuid;
begin
  return exists (select 1 from conversations c where c.id = sid and auth.uid() in (c.user_a, c.user_b))
      or exists (select 1 from channels ch where ch.id = sid and public.is_member(ch.space_id))
      or exists (select 1 from group_members gm where gm.group_id = sid and gm.user_id = auth.uid());
exception when others then return false;
end $$;

create or replace function public.can_attach_scope(scope text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare sid uuid := scope::uuid;
begin
  return exists (select 1 from conversations c where c.id = sid and auth.uid() in (c.user_a, c.user_b) and not public.blocked_between(c.user_a, c.user_b))
      or exists (select 1 from channels ch where ch.id = sid and public.has_perm(ch.space_id, 'attach_files'))
      or exists (select 1 from group_members gm where gm.group_id = sid and gm.user_id = auth.uid());
exception when others then return false;
end $$;

create function public.is_friend(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public
as $$ select exists (select 1 from friendships f where f.status = 'accepted' and ((f.user_a = a and f.user_b = b) or (f.user_a = b and f.user_b = a))) $$;

create function public.create_group(group_name text, member_ids uuid[]) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); gid uuid; ids uuid[];
begin
  if me is null then raise exception 'Not signed in'; end if;
  select coalesce(array_agg(distinct x), '{}') into ids from unnest(member_ids) x where x is not null and x <> me;
  if cardinality(ids) < 1 then raise exception 'Pick at least one friend.'; end if;
  if cardinality(ids) > 9 then raise exception 'A group can have up to 10 people.'; end if;
  if exists (select 1 from unnest(ids) x where not public.is_friend(me, x)) then raise exception 'You can only add your friends.'; end if;
  insert into groups (name, owner_id) values (btrim(group_name), me) returning id into gid;
  insert into group_members (group_id, user_id) values (gid, me);
  insert into group_members (group_id, user_id) select gid, x from unnest(ids) x;
  return gid;
end $$;

create function public.add_group_member(gid uuid, uid uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if not exists (select 1 from group_members where group_id = gid and user_id = me) then raise exception 'You are not in this group.'; end if;
  if not public.is_friend(me, uid) then raise exception 'You can only add your friends.'; end if;
  if (select count(*) from group_members where group_id = gid) >= 10 then raise exception 'A group can have up to 10 people.'; end if;
  insert into group_members (group_id, user_id) values (gid, uid) on conflict do nothing;
end $$;

create function public.remove_group_member(gid uuid, uid uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from groups where id = gid and owner_id = auth.uid()) then raise exception 'Only the group owner can remove people.'; end if;
  if uid = auth.uid() then raise exception 'Leave the group instead.'; end if;
  delete from group_members where group_id = gid and user_id = uid;
end $$;

create function public.leave_group(gid uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); next_owner uuid;
begin
  delete from group_members where group_id = gid and user_id = me;
  if not found then return; end if;
  select user_id into next_owner from group_members where group_id = gid order by joined_at, user_id limit 1;
  if next_owner is null then delete from groups where id = gid;
  else update groups set owner_id = next_owner where id = gid and owner_id is not distinct from me;
  end if;
end $$;

create function public.start_group_call(gid uuid) returns public.group_calls
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); r public.group_calls;
begin
  if not exists (select 1 from group_members where group_id = gid and user_id = me) then raise exception 'You are not in this group.'; end if;
  update group_calls set ended_at = now() where group_id = gid and ended_at is null and alive_at < now() - interval '45 seconds';
  select * into r from group_calls where group_id = gid and ended_at is null order by created_at desc limit 1;
  if found then return r; end if;
  insert into group_calls (group_id, started_by) values (gid, me) returning * into r;
  return r;
end $$;

create function public.ping_group_call(cid uuid) returns void
language sql security definer set search_path = public
as $$ update group_calls set alive_at = now() where id = cid and ended_at is null and group_id in (select group_id from group_members where user_id = auth.uid()) $$;

create function public.end_group_call(cid uuid) returns void
language sql security definer set search_path = public
as $$ update group_calls set ended_at = now() where id = cid and ended_at is null and group_id in (select group_id from group_members where user_id = auth.uid()) $$;

revoke execute on function public.is_friend(uuid, uuid), public.create_group(text, uuid[]), public.add_group_member(uuid, uuid), public.remove_group_member(uuid, uuid),
  public.leave_group(uuid), public.start_group_call(uuid), public.ping_group_call(uuid), public.end_group_call(uuid) from public, anon;
grant execute on function public.create_group(text, uuid[]), public.add_group_member(uuid, uuid), public.remove_group_member(uuid, uuid),
  public.leave_group(uuid), public.start_group_call(uuid), public.ping_group_call(uuid), public.end_group_call(uuid) to authenticated, service_role;
grant execute on function public.is_friend(uuid, uuid) to service_role;

alter publication supabase_realtime add table public.groups, public.group_members, public.group_calls;