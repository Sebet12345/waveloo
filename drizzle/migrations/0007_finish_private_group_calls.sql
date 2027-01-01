CREATE TABLE public.group_call_members (
 call_id uuid NOT NULL REFERENCES public.group_calls ON DELETE CASCADE,
 user_id uuid NOT NULL REFERENCES public.profiles ON DELETE CASCADE,
 alive_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(call_id,user_id)
);
CREATE INDEX group_call_members_user_idx ON public.group_call_members(user_id);
GRANT SELECT ON public.group_call_members TO authenticated;
GRANT ALL ON public.group_call_members TO service_role;
ALTER TABLE public.group_call_members ENABLE ROW LEVEL SECURITY;
CREATE POLICY group_call_members_read ON public.group_call_members FOR SELECT TO authenticated USING (EXISTS(SELECT 1 FROM public.group_calls c WHERE c.id=call_id AND c.group_id IN (SELECT public.user_group_ids())));
CREATE OR REPLACE FUNCTION public.start_group_call(gid uuid) RETURNS public.group_calls LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE me uuid:=auth.uid(); r public.group_calls;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.group_members WHERE group_id=gid AND user_id=me) THEN RAISE EXCEPTION 'You are not in this group.'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(gid::text,0));
 UPDATE public.group_calls SET ended_at=now() WHERE group_id=gid AND ended_at IS NULL AND alive_at<now()-interval '45 seconds';
 SELECT * INTO r FROM public.group_calls WHERE group_id=gid AND ended_at IS NULL ORDER BY created_at DESC LIMIT 1;
 IF NOT FOUND THEN INSERT INTO public.group_calls(group_id,started_by) VALUES(gid,me) RETURNING * INTO r; END IF;
 RETURN r;
END $$;
CREATE FUNCTION public.join_group_call(cid uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE gid uuid;
BEGIN
 SELECT group_id INTO gid FROM public.group_calls WHERE id=cid;
 IF gid IS NULL THEN RAISE EXCEPTION 'Call not found.'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(gid::text,0));
 IF NOT EXISTS(SELECT 1 FROM public.group_members WHERE group_id=gid AND user_id=auth.uid()) THEN RAISE EXCEPTION 'You are not in this group.'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.group_calls WHERE id=cid AND ended_at IS NULL AND alive_at>now()-interval '45 seconds') THEN RAISE EXCEPTION 'This call has ended.'; END IF;
 INSERT INTO public.group_call_members(call_id,user_id) VALUES(cid,auth.uid()) ON CONFLICT(call_id,user_id) DO UPDATE SET alive_at=now();
 UPDATE public.group_calls SET alive_at=now() WHERE id=cid;
END $$;
CREATE OR REPLACE FUNCTION public.ping_group_call(cid uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.group_calls c JOIN public.group_members m ON m.group_id=c.group_id WHERE c.id=cid AND c.ended_at IS NULL AND m.user_id=auth.uid()) THEN RAISE EXCEPTION 'This call is no longer available.'; END IF;
 UPDATE public.group_call_members SET alive_at=now() WHERE call_id=cid AND user_id=auth.uid();
 IF NOT FOUND THEN RAISE EXCEPTION 'You are not in this call.'; END IF;
 DELETE FROM public.group_call_members WHERE call_id=cid AND alive_at<now()-interval '45 seconds';
 UPDATE public.group_calls SET alive_at=now() WHERE id=cid;
END $$;
CREATE FUNCTION public.leave_group_call(cid uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE gid uuid;
BEGIN
 SELECT group_id INTO gid FROM public.group_calls WHERE id=cid;
 IF gid IS NULL THEN RETURN; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(gid::text,0));
 DELETE FROM public.group_call_members WHERE call_id=cid AND user_id=auth.uid();
 DELETE FROM public.group_call_members WHERE call_id=cid AND alive_at<now()-interval '45 seconds';
 IF NOT EXISTS(SELECT 1 FROM public.group_call_members WHERE call_id=cid) THEN UPDATE public.group_calls SET ended_at=now() WHERE id=cid AND ended_at IS NULL; END IF;
END $$;
REVOKE ALL ON FUNCTION public.join_group_call(uuid),public.leave_group_call(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.join_group_call(uuid),public.leave_group_call(uuid) TO authenticated,service_role;
CREATE FUNCTION public.can_join_group_audio(topic text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM public.group_calls c JOIN public.group_members m ON m.group_id=c.group_id JOIN public.group_call_members cm ON cm.call_id=c.id AND cm.user_id=m.user_id WHERE 'group-audio:'||c.id::text=topic AND c.ended_at IS NULL AND m.user_id=auth.uid());
$$;
REVOKE ALL ON FUNCTION public.can_join_group_audio(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.can_join_group_audio(text) TO authenticated,service_role;
CREATE POLICY group_audio_receive ON realtime.messages FOR SELECT TO authenticated USING (public.can_join_group_audio(realtime.topic()));
CREATE POLICY group_audio_send ON realtime.messages FOR INSERT TO authenticated WITH CHECK (public.can_join_group_audio(realtime.topic()));
ALTER PUBLICATION supabase_realtime ADD TABLE public.group_call_members;