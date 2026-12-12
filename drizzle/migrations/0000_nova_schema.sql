-- ===== 001_core =====

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  username text not null check (username::text ~ '^[A-Za-z0-9_]{3,20}$'),
  display_name text not null check (char_length(display_name) between 1 and 32),
  username_changed_at timestamptz
);
create unique index profiles_username_lower on public.profiles (lower(username));
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_a uuid not null references public.profiles on delete cascade,
  user_b uuid not null references public.profiles on delete cascade,
  check (user_a < user_b), unique (user_a, user_b)
);
create table public.messages (
  id bigint generated always as identity primary key,
  conversation_id uuid not null references public.conversations on delete cascade,
  sender_id uuid not null default auth.uid() references public.profiles on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index on public.messages (conversation_id, id desc);

create function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, username, display_name) values (
    new.id, new.raw_user_meta_data->>'username',
    left(coalesce(nullif(btrim(new.raw_user_meta_data->>'display_name'), ''), new.raw_user_meta_data->>'username'), 32));
  return new;
end $$;
create trigger on_signup after insert on auth.users for each row execute function public.handle_new_user();

-- 14-day cooldown, enforced in the database
create function public.guard_username() returns trigger language plpgsql as $$
begin
  new.username_changed_at := old.username_changed_at;
  if new.username::text is distinct from old.username::text then
    if old.username_changed_at > now() - interval '14 days' then
      raise exception 'You can only change your username once every 14 days.';
    end if;
    new.username_changed_at := now();
  end if;
  return new;
end $$;
create trigger username_cooldown before update on public.profiles for each row execute function public.guard_username();

create function public.username_available(name text) returns boolean language sql security definer set search_path = public as
$$ select not exists (select 1 from profiles where lower(username) = lower(name)) $$;

create function public.open_dm(other uuid) returns uuid language plpgsql security definer set search_path = public as $$
declare cid uuid;
begin
  if auth.uid() is null or other = auth.uid() then raise exception 'Invalid recipient'; end if;
  insert into conversations (user_a, user_b) values (least(auth.uid(), other), greatest(auth.uid(), other))
  on conflict (user_a, user_b) do update set user_a = excluded.user_a returning id into cid;
  return cid;
end $$;
revoke execute on function public.open_dm(uuid) from public, anon;
grant execute on function public.open_dm(uuid) to authenticated;

alter table public.profiles enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
revoke all on public.profiles, public.conversations, public.messages from anon, authenticated;
grant select on public.profiles, public.conversations, public.messages to authenticated;
grant update (username, display_name) on public.profiles to authenticated;
grant insert (conversation_id, body) on public.messages to authenticated;

create policy read_profiles on public.profiles for select to authenticated using (true);
create policy edit_own on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy read_own_dms on public.conversations for select to authenticated using (auth.uid() in (user_a, user_b));
create policy read_messages on public.messages for select to authenticated using (
  exists (select 1 from public.conversations c where c.id = conversation_id and auth.uid() in (c.user_a, c.user_b)));
create policy send_messages on public.messages for insert to authenticated with check (
  sender_id = auth.uid() and exists (select 1 from public.conversations c where c.id = conversation_id and auth.uid() in (c.user_a, c.user_b)));

alter publication supabase_realtime add table public.messages, public.conversations;

-- ===== 002_features =====
-- Nova 002: profile extras, friends/blocks, spaces (servers), channels, roles, invites, bans,
-- message upgrades (channels, replies, edits, attachments), reactions, storage.
-- Run AFTER 001_core.sql in the Supabase SQL Editor.

-- ───────────────────────── Profiles ─────────────────────────
alter table public.profiles
  add column avatar_path text,
  add column bio text check (char_length(bio) <= 300),
  add column custom_status text check (char_length(custom_status) <= 80),
  add column banner_color text check (banner_color ~ '^#[0-9A-Fa-f]{6}$'),
  add column theme jsonb check (pg_column_size(theme) < 40000);
grant update (avatar_path, bio, custom_status, banner_color, theme) on public.profiles to authenticated;

-- ───────────────────────── Friends & blocks ─────────────────────────
create table public.friendships (
  user_a uuid not null references public.profiles on delete cascade,
  user_b uuid not null references public.profiles on delete cascade,
  requested_by uuid not null references public.profiles on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  primary key (user_a, user_b), check (user_a < user_b)
);
create index on public.friendships (user_b);

create table public.blocks (
  blocker uuid not null default auth.uid() references public.profiles on delete cascade,
  blocked uuid not null references public.profiles on delete cascade,
  primary key (blocker, blocked), check (blocker <> blocked)
);

-- ───────────────────────── Spaces ─────────────────────────
create table public.spaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 40),
  description text check (char_length(description) <= 300),
  icon_path text,
  accent text check (accent ~ '^#[0-9A-Fa-f]{6}$'),
  owner_id uuid not null references public.profiles on delete cascade,
  default_permissions text[] not null default array['send_messages', 'attach_files', 'add_reactions', 'create_invite'],
  created_at timestamptz not null default now(),
  check (default_permissions <@ array['administrator','manage_space','manage_channels','manage_roles','manage_messages','kick','ban','create_invite','send_messages','attach_files','add_reactions','mention_everyone'])
);
create table public.space_members (
  space_id uuid not null references public.spaces on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  nickname text check (char_length(nickname) between 1 and 32),
  joined_at timestamptz not null default now(),
  primary key (space_id, user_id)
);
create index on public.space_members (user_id);

create table public.roles (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 32),
  color text not null default '#99AAB5' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  position int not null default 1 check (position >= 1),
  permissions text[] not null default '{}',
  check (permissions <@ array['administrator','manage_space','manage_channels','manage_roles','manage_messages','kick','ban','create_invite','send_messages','attach_files','add_reactions','mention_everyone'])
);
create index on public.roles (space_id);

create table public.member_roles (
  space_id uuid not null,
  user_id uuid not null,
  role_id uuid not null references public.roles on delete cascade,
  primary key (user_id, role_id),
  foreign key (space_id, user_id) references public.space_members on delete cascade
);

create table public.channels (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces on delete cascade,
  name text not null check (name ~ '^[a-z0-9_-]{1,32}$'),
  topic text check (char_length(topic) <= 200),
  category text check (char_length(category) <= 32),
  kind text not null default 'text' check (kind in ('text', 'announcement')),
  position int not null default 0,
  created_at timestamptz not null default now()
);
create index on public.channels (space_id);

create table public.invites (
  code text primary key default substr(replace(gen_random_uuid()::text, '-', ''), 1, 10),
  space_id uuid not null references public.spaces on delete cascade,
  created_by uuid not null default auth.uid() references public.profiles on delete cascade,
  max_uses int check (max_uses > 0),
  uses int not null default 0,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.invites (space_id);

create table public.bans (
  space_id uuid not null references public.spaces on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  banned_by uuid references public.profiles on delete set null,
  reason text check (char_length(reason) <= 200),
  created_at timestamptz not null default now(),
  primary key (space_id, user_id)
);

-- ───────────────────────── Permission helpers ─────────────────────────
create function public.is_member(sid uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from space_members where space_id = sid and user_id = auth.uid()) $$;

create function public.has_perm(sid uuid, perm text) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from spaces s where s.id = sid and s.owner_id = auth.uid())
  or (
    exists (select 1 from space_members m where m.space_id = sid and m.user_id = auth.uid())
    and (
      exists (select 1 from spaces s where s.id = sid and (perm = any (s.default_permissions) or 'administrator' = any (s.default_permissions)))
      or exists (select 1 from member_roles mr join roles r on r.id = mr.role_id
                 where mr.space_id = sid and mr.user_id = auth.uid() and (perm = any (r.permissions) or 'administrator' = any (r.permissions)))
    )
  )
$$;

-- highest role position of a member (owner = infinity); used for the role hierarchy
create function public.top_position(sid uuid, uid uuid) returns int language sql stable security definer set search_path = public as $$
  select case
    when exists (select 1 from spaces where id = sid and owner_id = uid) then 2147483647
    else coalesce((select max(r.position) from member_roles mr join roles r on r.id = mr.role_id where mr.space_id = sid and mr.user_id = uid), 0)
  end
$$;

create function public.blocked_between(a uuid, b uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from blocks where (blocker = a and blocked = b) or (blocker = b and blocked = a)) $$;

-- storage path helpers: the first folder of a path is a channel id or conversation id
create function public.can_read_scope(scope text) returns boolean language plpgsql stable security definer set search_path = public as $$
declare sid uuid := scope::uuid;
begin
  return exists (select 1 from conversations c where c.id = sid and auth.uid() in (c.user_a, c.user_b))
      or exists (select 1 from channels ch where ch.id = sid and public.is_member(ch.space_id));
exception when others then return false;
end $$;

create function public.can_attach_scope(scope text) returns boolean language plpgsql stable security definer set search_path = public as $$
declare sid uuid := scope::uuid;
begin
  return exists (select 1 from conversations c where c.id = sid and auth.uid() in (c.user_a, c.user_b) and not public.blocked_between(c.user_a, c.user_b))
      or exists (select 1 from channels ch where ch.id = sid and public.has_perm(ch.space_id, 'attach_files'));
exception when others then return false;
end $$;

create function public.can_manage_space_icon(scope text) returns boolean language plpgsql stable security definer set search_path = public as $$
begin
  return public.has_perm(scope::uuid, 'manage_space');
exception when others then return false;
end $$;

-- ───────────────────────── Guards (anti privilege escalation) ─────────────────────────
create function public.guard_role() returns trigger language plpgsql as $$
declare p text;
begin
  foreach p in array new.permissions loop
    if (tg_op = 'INSERT' or not (p = any (old.permissions))) and not public.has_perm(new.space_id, p) then
      raise exception 'You can''t grant a permission you don''t have: %', p;
    end if;
  end loop;
  return new;
end $$;
create trigger role_guard before insert or update on public.roles for each row execute function public.guard_role();

create function public.guard_space() returns trigger language plpgsql as $$
begin
  if new.default_permissions is distinct from old.default_permissions and old.owner_id <> auth.uid() then
    raise exception 'Only the owner can change the default permissions.';
  end if;
  return new;
end $$;
create trigger space_guard before update on public.spaces for each row execute function public.guard_space();

create function public.on_block() returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from friendships where user_a = least(new.blocker, new.blocked) and user_b = greatest(new.blocker, new.blocked);
  return new;
end $$;
create trigger block_removes_friend after insert on public.blocks for each row execute function public.on_block();

-- ───────────────────────── RPCs ─────────────────────────
create function public.create_space(space_name text) returns uuid language plpgsql security definer set search_path = public as $$
declare sid uuid;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if (select count(*) from spaces where owner_id = auth.uid()) >= 20 then raise exception 'You can own at most 20 spaces.'; end if;
  insert into spaces (name, owner_id) values (btrim(space_name), auth.uid()) returning id into sid;
  insert into space_members (space_id, user_id) values (sid, auth.uid());
  insert into channels (space_id, name, category, position) values (sid, 'general', 'Text', 0);
  insert into roles (space_id, name, color, position, permissions)
    values (sid, 'Moderator', '#5FB3FF', 1, array['manage_messages', 'kick', 'mention_everyone']);
  return sid;
end $$;

create function public.join_space(invite_code text) returns uuid language plpgsql security definer set search_path = public as $$
declare inv invites;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  select * into inv from invites where code = btrim(invite_code) for update;
  if not found or (inv.expires_at is not null and inv.expires_at < now()) or (inv.max_uses is not null and inv.uses >= inv.max_uses) then
    raise exception 'This invite is invalid or has expired.';
  end if;
  if exists (select 1 from bans where space_id = inv.space_id and user_id = auth.uid()) then
    raise exception 'You are banned from this space.';
  end if;
  insert into space_members (space_id, user_id) values (inv.space_id, auth.uid()) on conflict do nothing;
  if found then update invites set uses = uses + 1 where code = inv.code; end if;
  return inv.space_id;
end $$;

create function public.leave_space(sid uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from spaces where id = sid and owner_id = auth.uid()) then
    raise exception 'Owners can''t leave. Delete the space instead.';
  end if;
  delete from space_members where space_id = sid and user_id = auth.uid();
end $$;

create function public.kick_member(sid uuid, uid uuid, do_ban boolean default false, why text default null) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.has_perm(sid, case when do_ban then 'ban' else 'kick' end) then raise exception 'Missing permission'; end if;
  if uid = auth.uid() then raise exception 'You can''t do that to yourself'; end if;
  if public.top_position(sid, auth.uid()) <= public.top_position(sid, uid) then raise exception 'That member''s role is equal to or higher than yours.'; end if;
  delete from space_members where space_id = sid and user_id = uid;
  if do_ban then
    insert into bans (space_id, user_id, banned_by, reason) values (sid, uid, auth.uid(), left(why, 200)) on conflict do nothing;
  end if;
end $$;

create function public.unban_member(sid uuid, uid uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.has_perm(sid, 'ban') then raise exception 'Missing permission'; end if;
  delete from bans where space_id = sid and user_id = uid;
end $$;

create function public.set_member_role(sid uuid, uid uuid, rid uuid, on_off boolean) returns void language plpgsql security definer set search_path = public as $$
declare rpos int;
begin
  if not public.has_perm(sid, 'manage_roles') then raise exception 'Missing permission'; end if;
  select position into rpos from roles where id = rid and space_id = sid;
  if rpos is null then raise exception 'Unknown role'; end if;
  if public.top_position(sid, auth.uid()) <= rpos then raise exception 'That role is equal to or higher than your highest role.'; end if;
  if uid <> auth.uid() and public.top_position(sid, auth.uid()) <= public.top_position(sid, uid) then
    raise exception 'That member''s role is equal to or higher than yours.';
  end if;
  if not exists (select 1 from space_members where space_id = sid and user_id = uid) then raise exception 'Not a member'; end if;
  if on_off then
    insert into member_roles (space_id, user_id, role_id) values (sid, uid, rid) on conflict do nothing;
  else
    delete from member_roles where user_id = uid and role_id = rid;
  end if;
end $$;

-- friend_request also ACCEPTS when the other person already asked you
create function public.friend_request(other uuid) returns text language plpgsql security definer set search_path = public as $$
declare a uuid := least(auth.uid(), other); b uuid := greatest(auth.uid(), other); f friendships;
begin
  if auth.uid() is null or other = auth.uid() then raise exception 'Invalid user'; end if;
  if public.blocked_between(auth.uid(), other) then raise exception 'You can''t send a request to this user.'; end if;
  select * into f from friendships where user_a = a and user_b = b;
  if not found then
    insert into friendships (user_a, user_b, requested_by) values (a, b, auth.uid());
    return 'pending';
  elsif f.status = 'pending' and f.requested_by <> auth.uid() then
    update friendships set status = 'accepted' where user_a = a and user_b = b;
    return 'accepted';
  end if;
  return f.status;
end $$;

-- decline, cancel or unfriend
create function public.remove_friend(other uuid) returns void language sql security definer set search_path = public as
$$ delete from friendships where user_a = least(auth.uid(), other) and user_b = greatest(auth.uid(), other) $$;

-- open_dm: refuse when blocked
create or replace function public.open_dm(other uuid) returns uuid language plpgsql security definer set search_path = public as $$
declare cid uuid;
begin
  if auth.uid() is null or other = auth.uid() then raise exception 'Invalid recipient'; end if;
  if public.blocked_between(auth.uid(), other) then raise exception 'You can''t message this user.'; end if;
  insert into conversations (user_a, user_b) values (least(auth.uid(), other), greatest(auth.uid(), other))
  on conflict (user_a, user_b) do update set user_a = excluded.user_a returning id into cid;
  return cid;
end $$;

revoke execute on function
  public.is_member(uuid), public.has_perm(uuid, text), public.top_position(uuid, uuid), public.blocked_between(uuid, uuid),
  public.can_read_scope(text), public.can_attach_scope(text), public.can_manage_space_icon(text),
  public.create_space(text), public.join_space(text), public.leave_space(uuid),
  public.kick_member(uuid, uuid, boolean, text), public.unban_member(uuid, uuid),
  public.set_member_role(uuid, uuid, uuid, boolean), public.friend_request(uuid), public.remove_friend(uuid)
from public, anon;
grant execute on function
  public.is_member(uuid), public.has_perm(uuid, text), public.top_position(uuid, uuid), public.blocked_between(uuid, uuid),
  public.can_read_scope(text), public.can_attach_scope(text), public.can_manage_space_icon(text),
  public.create_space(text), public.join_space(text), public.leave_space(uuid),
  public.kick_member(uuid, uuid, boolean, text), public.unban_member(uuid, uuid),
  public.set_member_role(uuid, uuid, uuid, boolean), public.friend_request(uuid), public.remove_friend(uuid)
to authenticated;

-- ───────────────────────── Messages: channels, replies, edits, attachments ─────────────────────────
alter table public.messages alter column conversation_id drop not null;
alter table public.messages add column channel_id uuid references public.channels on delete cascade;
alter table public.messages add column reply_to bigint references public.messages on delete set null;
alter table public.messages add column attachments jsonb not null default '[]';
alter table public.messages add column edited_at timestamptz;
alter table public.messages add constraint one_scope check (num_nonnulls(conversation_id, channel_id) = 1);
alter table public.messages add constraint attachments_ok check (jsonb_typeof(attachments) = 'array' and jsonb_array_length(attachments) <= 10);
alter table public.messages drop constraint messages_body_check;
alter table public.messages add constraint body_ok check (char_length(body) <= 4000 and (char_length(btrim(body)) > 0 or jsonb_array_length(attachments) > 0));
create index on public.messages (channel_id, id desc);

create function public.touch_edit() returns trigger language plpgsql as $$
begin
  if new.body is distinct from old.body then new.edited_at := now(); end if;
  return new;
end $$;
create trigger message_edited before update on public.messages for each row execute function public.touch_edit();

drop policy read_messages on public.messages;
drop policy send_messages on public.messages;

create policy read_messages on public.messages for select to authenticated using (
  (conversation_id is not null and exists (select 1 from public.conversations c where c.id = conversation_id and auth.uid() in (c.user_a, c.user_b)))
  or (channel_id is not null and exists (select 1 from public.channels ch where ch.id = channel_id and public.is_member(ch.space_id))));

create policy send_messages on public.messages for insert to authenticated with check (
  sender_id = auth.uid() and (
    (conversation_id is not null and exists (select 1 from public.conversations c where c.id = conversation_id
        and auth.uid() in (c.user_a, c.user_b) and not public.blocked_between(c.user_a, c.user_b)))
    or (channel_id is not null and exists (select 1 from public.channels ch where ch.id = channel_id
        and public.has_perm(ch.space_id, 'send_messages')
        and (jsonb_array_length(attachments) = 0 or public.has_perm(ch.space_id, 'attach_files'))))));

create policy edit_own_message on public.messages for update to authenticated using (sender_id = auth.uid()) with check (sender_id = auth.uid());
create policy delete_message on public.messages for delete to authenticated using (
  sender_id = auth.uid()
  or (channel_id is not null and exists (select 1 from public.channels ch where ch.id = channel_id and public.has_perm(ch.space_id, 'manage_messages'))));

grant insert (conversation_id, channel_id, body, reply_to, attachments) on public.messages to authenticated;
grant update (body) on public.messages to authenticated;
grant delete on public.messages to authenticated;

-- ───────────────────────── Reactions ─────────────────────────
create table public.message_reactions (
  message_id bigint not null references public.messages on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  emoji text not null check (char_length(emoji) between 1 and 32),
  primary key (message_id, user_id, emoji)
);

-- ───────────────────────── Row level security ─────────────────────────
alter table public.friendships enable row level security;
alter table public.blocks enable row level security;
alter table public.spaces enable row level security;
alter table public.space_members enable row level security;
alter table public.roles enable row level security;
alter table public.member_roles enable row level security;
alter table public.channels enable row level security;
alter table public.invites enable row level security;
alter table public.bans enable row level security;
alter table public.message_reactions enable row level security;

revoke all on public.friendships, public.blocks, public.spaces, public.space_members, public.roles, public.member_roles,
  public.channels, public.invites, public.bans, public.message_reactions from anon, authenticated;

grant select on public.friendships, public.spaces, public.space_members, public.roles, public.member_roles,
  public.channels, public.invites, public.bans, public.message_reactions, public.blocks to authenticated;
grant insert (blocked) on public.blocks to authenticated;
grant delete on public.blocks to authenticated;
grant update (name, description, icon_path, accent, default_permissions) on public.spaces to authenticated;
grant delete on public.spaces to authenticated;
grant update (nickname) on public.space_members to authenticated;
grant insert (space_id, name, color, position, permissions), update (name, color, position, permissions) on public.roles to authenticated;
grant delete on public.roles to authenticated;
grant insert (space_id, name, topic, category, kind, position), update (name, topic, category, kind, position) on public.channels to authenticated;
grant delete on public.channels to authenticated;
grant insert (space_id, max_uses, expires_at) on public.invites to authenticated;
grant delete on public.invites to authenticated;
grant insert (message_id, emoji) on public.message_reactions to authenticated;
grant delete on public.message_reactions to authenticated;

create policy own_friendships on public.friendships for select to authenticated using (auth.uid() in (user_a, user_b));
create policy own_blocks on public.blocks for select to authenticated using (blocker = auth.uid());
create policy add_block on public.blocks for insert to authenticated with check (blocker = auth.uid());
create policy remove_block on public.blocks for delete to authenticated using (blocker = auth.uid());

create policy read_spaces on public.spaces for select to authenticated using (public.is_member(id));
create policy edit_space on public.spaces for update to authenticated using (public.has_perm(id, 'manage_space')) with check (public.has_perm(id, 'manage_space'));
create policy delete_space on public.spaces for delete to authenticated using (owner_id = auth.uid());

create policy read_members on public.space_members for select to authenticated using (public.is_member(space_id));
create policy edit_nickname on public.space_members for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy read_roles on public.roles for select to authenticated using (public.is_member(space_id));
create policy add_role on public.roles for insert to authenticated
  with check (public.has_perm(space_id, 'manage_roles') and position < public.top_position(space_id, auth.uid()));
create policy edit_role on public.roles for update to authenticated
  using (public.has_perm(space_id, 'manage_roles') and position < public.top_position(space_id, auth.uid()))
  with check (position < public.top_position(space_id, auth.uid()));
create policy delete_role on public.roles for delete to authenticated
  using (public.has_perm(space_id, 'manage_roles') and position < public.top_position(space_id, auth.uid()));

create policy read_member_roles on public.member_roles for select to authenticated using (public.is_member(space_id));

create policy read_channels on public.channels for select to authenticated using (public.is_member(space_id));
create policy add_channel on public.channels for insert to authenticated with check (public.has_perm(space_id, 'manage_channels'));
create policy edit_channel on public.channels for update to authenticated using (public.has_perm(space_id, 'manage_channels')) with check (public.has_perm(space_id, 'manage_channels'));
create policy delete_channel on public.channels for delete to authenticated using (public.has_perm(space_id, 'manage_channels'));

create policy read_invites on public.invites for select to authenticated using (public.has_perm(space_id, 'create_invite'));
create policy add_invite on public.invites for insert to authenticated with check (public.has_perm(space_id, 'create_invite') and created_by = auth.uid());
create policy delete_invite on public.invites for delete to authenticated using (created_by = auth.uid() or public.has_perm(space_id, 'manage_space'));

create policy read_bans on public.bans for select to authenticated using (public.has_perm(space_id, 'ban'));

create policy read_reactions on public.message_reactions for select to authenticated using (exists (select 1 from public.messages m where m.id = message_id));
create policy add_reaction on public.message_reactions for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.messages m where m.id = message_id));
create policy remove_reaction on public.message_reactions for delete to authenticated using (user_id = auth.uid());

-- ───────────────────────── Storage ─────────────────────────
-- buckets 'avatars' (public, 2 MB images) and 'attachments' (private, 25 MB) are created via the Storage API

-- avatars/<user id>/…  and  avatars/spaces/<space id>/…
create policy avatars_own on storage.objects for all to authenticated
  using (bucket_id = 'avatars' and ((storage.foldername(name))[1] = auth.uid()::text
    or ((storage.foldername(name))[1] = 'spaces' and public.can_manage_space_icon((storage.foldername(name))[2]))))
  with check (bucket_id = 'avatars' and ((storage.foldername(name))[1] = auth.uid()::text
    or ((storage.foldername(name))[1] = 'spaces' and public.can_manage_space_icon((storage.foldername(name))[2]))));

-- avatars bucket is private on Lovable Cloud: every signed-in user may view avatars, banners and space icons
create policy avatars_read on storage.objects for select to authenticated using (bucket_id = 'avatars');

-- attachments/<channel or conversation id>/…
create policy attachments_read on storage.objects for select to authenticated
  using (bucket_id = 'attachments' and public.can_read_scope((storage.foldername(name))[1]));
create policy attachments_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'attachments' and public.can_attach_scope((storage.foldername(name))[1]));

-- ───────────────────────── Realtime ─────────────────────────
alter publication supabase_realtime add table public.message_reactions, public.friendships, public.spaces,
  public.space_members, public.channels, public.roles, public.member_roles;

-- ===== 003_profile_cosmetics =====
-- Nova 003: banner images, avatar frames, profile card styles, pronouns. Run after 002.
alter table public.profiles
  add column banner_path text,
  add column avatar_frame text not null default 'none' check (avatar_frame in ('none','ring','double','dashed','gradient','rainbow','neon','gold','pulse')),
  add column frame_color text check (frame_color ~ '^#[0-9A-Fa-f]{6}$'),
  add column card_style text not null default 'none' check (card_style in ('none','solid','gradient','neon','dashed','double','glass')),
  add column pronouns text check (char_length(pronouns) <= 24);
grant update (banner_path, avatar_frame, frame_color, card_style, pronouns) on public.profiles to authenticated;

-- ===== 004_name_fonts_frames =====
-- Nova 004: name fonts, more avatar frames, more card styles. Run after 003.
alter table public.profiles drop constraint if exists profiles_avatar_frame_check;
alter table public.profiles add constraint profiles_avatar_frame_check check (avatar_frame in (
  'none','ring','double','dashed','gradient','rainbow','neon','gold','pulse',
  'fire','ice','ocean','sunset','toxic','candy','electric','spin','pixel','galaxy'));

alter table public.profiles drop constraint if exists profiles_card_style_check;
alter table public.profiles add constraint profiles_card_style_check check (card_style in (
  'none','solid','gradient','neon','dashed','double','glass','rainbow','aurora'));

alter table public.profiles add column if not exists name_font text not null default 'default'
  check (name_font in ('default','pixel','blocky','terminal','heavy','comic','marker','gothic','script','hand','horror','future','elegant','bubble'));
grant update (name_font) on public.profiles to authenticated;

-- ===== 005_frames_v2 =====
-- Nova 005: new avatar frames (shapes). Run after 004. Old frame names stay valid.
alter table public.profiles drop constraint if exists profiles_avatar_frame_check;
alter table public.profiles add constraint profiles_avatar_frame_check check (avatar_frame in (
  'none','ring','double','dashed','gradient','rainbow','neon','gold','pulse',
  'fire','ice','ocean','sunset','toxic','candy','electric','spin','pixel','galaxy',
  'clean','glitch','orbit','cat','horns','halo','crown','headset'));

-- ===== 006_frames_v3 =====
-- Nova 006: more avatar frames. Run after 005. Old frame names stay valid.
alter table public.profiles drop constraint if exists profiles_avatar_frame_check;
alter table public.profiles add constraint profiles_avatar_frame_check check (avatar_frame in (
  'none','ring','double','dashed','gradient','rainbow','neon','gold','pulse',
  'fire','ice','ocean','sunset','toxic','candy','electric','spin','pixel','galaxy',
  'clean','glitch','orbit','cat','horns','halo','crown','headset',
  'sketch','hex','spikes','gear','sparkle','bunny','angel','bat'));

-- ===== 007_nitro_style =====
-- Nova 007: name effects, two-colour banner, profile badges. Run after 006.
alter table public.profiles
  add column if not exists name_effect text not null default 'none' check (name_effect in ('none','gradient','shimmer','glow')),
  add column if not exists name_color text check (name_color ~ '^#[0-9A-Fa-f]{6}$'),
  add column if not exists name_color2 text check (name_color2 ~ '^#[0-9A-Fa-f]{6}$'),
  add column if not exists banner_color2 text check (banner_color2 ~ '^#[0-9A-Fa-f]{6}$'),
  add column if not exists badges text[] not null default '{}'
    check (cardinality(badges) <= 4 and badges <@ array['star','bolt','heart','moon','flame','diamond']);
grant update (name_effect, name_color, name_color2, banner_color2, badges) on public.profiles to authenticated;

-- ===== 008_animated_cosmetics =====
-- Nova 008: animated banners, more avatar frames, animated card borders. Run after 007.
alter table public.profiles add column if not exists banner_fx text not null default 'none'
  check (banner_fx in ('none','aurora','waves','stars','rain','grid','lava','shimmer','galaxy'));
grant update (banner_fx) on public.profiles to authenticated;

alter table public.profiles drop constraint if exists profiles_card_style_check;
alter table public.profiles add constraint profiles_card_style_check check (card_style in (
  'none','solid','gradient','neon','dashed','double','glass','rainbow','aurora',
  'spin','cyber','pulse','frost','shine','fire'));

alter table public.profiles drop constraint if exists profiles_avatar_frame_check;
alter table public.profiles add constraint profiles_avatar_frame_check check (avatar_frame in (
  'none','ring','double','dashed','gradient','rainbow','neon','gold','pulse',
  'fire','ice','ocean','sunset','toxic','candy','electric','spin','pixel','galaxy',
  'clean','glitch','orbit','cat','horns','halo','crown','headset',
  'sketch','hex','spikes','gear','sparkle','bunny','angel','bat',
  'santa','witch','party','laurel','flowers','hearts','snow',
  'aura','comet','fireflies','plasma','inferno','frost','lightning','sakura','cosmos','wingsangel','wingsbat','bubbles','confetti','sonar','ember'));

-- ===== additions for the migrated project =====
-- find_user_id is called by the app but was missing from the source migration files.
create function public.find_user_id(name text) returns uuid language sql stable security definer set search_path = public as
$$ select id from profiles where lower(username) = lower(btrim(name)) limit 1 $$;
revoke execute on function public.find_user_id(text) from public, anon;
grant execute on function public.find_user_id(text) to authenticated;
-- sign-up form checks availability before the visitor has an account
grant execute on function public.username_available(text) to anon, authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
create index if not exists conversations_user_b_idx on public.conversations (user_b);
create index if not exists messages_sender_idx on public.messages (sender_id);
create index if not exists message_reactions_user_idx on public.message_reactions (user_id);
