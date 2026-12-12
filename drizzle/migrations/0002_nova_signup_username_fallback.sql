create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
declare uname text := new.raw_user_meta_data->>'username';
begin
  if uname is null or uname !~ '^[A-Za-z0-9_]{3,20}$' then
    uname := 'user_' || substr(replace(new.id::text, '-', ''), 1, 12);
  end if;
  insert into profiles (id, username, display_name) values (
    new.id, uname,
    left(coalesce(nullif(btrim(new.raw_user_meta_data->>'display_name'), ''), uname), 32));
  return new;
end $$;