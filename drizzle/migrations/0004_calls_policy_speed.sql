alter policy calls_read on public.calls using ((select auth.uid()) in (caller_id, callee_id));
alter policy calls_change on public.calls
  using ((select auth.uid()) in (caller_id, callee_id))
  with check ((select auth.uid()) in (caller_id, callee_id));
alter policy calls_start on public.calls with check (
  caller_id = (select auth.uid()) and status = 'ringing'
  and exists (
    select 1 from public.conversations c
    where c.id = conversation_id
      and (select auth.uid()) in (c.user_a, c.user_b)
      and callee_id in (c.user_a, c.user_b)
      and callee_id <> (select auth.uid())
      and not public.blocked_between(c.user_a, c.user_b)
  )
);