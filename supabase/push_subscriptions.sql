create table public.push_subscriptions (
  endpoint text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  keys jsonb not null,
  created_at timestamptz not null default now()
);
create index on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;

grant select, insert, delete on public.push_subscriptions to authenticated;
grant all on public.push_subscriptions to service_role;

create policy "own select" on public.push_subscriptions for select to authenticated using (auth.uid() = user_id);
create policy "own insert" on public.push_subscriptions for insert to authenticated with check (auth.uid() = user_id);
create policy "own delete" on public.push_subscriptions for delete to authenticated using (auth.uid() = user_id);

-- Gleiches Gerät erneut / anderer Account: alten Eintrag ersetzen
create function public.replace_push_subscription() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.push_subscriptions where endpoint = new.endpoint;
  return new;
end $$;

create trigger replace_push_subscription before insert on public.push_subscriptions
for each row execute function public.replace_push_subscription();
