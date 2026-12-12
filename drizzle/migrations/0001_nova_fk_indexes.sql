create index if not exists bans_banned_by_idx on public.bans (banned_by);
create index if not exists bans_user_id_idx on public.bans (user_id);
create index if not exists blocks_blocked_idx on public.blocks (blocked);
create index if not exists friendships_requested_by_idx on public.friendships (requested_by);
create index if not exists invites_created_by_idx on public.invites (created_by);
create index if not exists member_roles_role_id_idx on public.member_roles (role_id);
create index if not exists member_roles_space_user_idx on public.member_roles (space_id, user_id);
create index if not exists messages_reply_to_idx on public.messages (reply_to);
create index if not exists spaces_owner_id_idx on public.spaces (owner_id);