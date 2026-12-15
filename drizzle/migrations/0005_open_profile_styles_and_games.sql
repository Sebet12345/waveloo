ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_avatar_frame_check,
  DROP CONSTRAINT IF EXISTS profiles_name_effect_check,
  DROP CONSTRAINT IF EXISTS profiles_banner_fx_check,
  DROP CONSTRAINT IF EXISTS profiles_card_style_check,
  DROP CONSTRAINT IF EXISTS profiles_name_font_check;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_avatar_frame_check CHECK (avatar_frame ~ '^[a-z0-9_-]{1,40}$'),
  ADD CONSTRAINT profiles_name_effect_check CHECK (name_effect ~ '^[a-z0-9_-]{1,40}$'),
  ADD CONSTRAINT profiles_banner_fx_check CHECK (banner_fx ~ '^[a-z0-9_-]{1,40}$'),
  ADD CONSTRAINT profiles_card_style_check CHECK (card_style ~ '^[a-z0-9_-]{1,40}$'),
  ADD CONSTRAINT profiles_name_font_check CHECK (name_font ~ '^[a-z0-9_-]{1,40}$');

CREATE TABLE public.games (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('tictactoe', 'chess')),
  player_a uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  player_b uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  state jsonb NOT NULL CHECK (pg_column_size(state) < 20000),
  turn uuid NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'won', 'draw', 'resigned')),
  winner uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (player_a <> player_b)
);
CREATE INDEX games_conversation_idx ON public.games (conversation_id, created_at DESC);
CREATE INDEX games_player_a_idx ON public.games (player_a);
CREATE INDEX games_player_b_idx ON public.games (player_b);
CREATE UNIQUE INDEX games_one_active_idx ON public.games (conversation_id, kind) WHERE status = 'active';

GRANT SELECT, INSERT, UPDATE ON public.games TO authenticated;
GRANT ALL ON public.games TO service_role;
ALTER TABLE public.games ENABLE ROW LEVEL SECURITY;

CREATE POLICY games_read ON public.games FOR SELECT TO authenticated
  USING ((select auth.uid()) = player_a OR (select auth.uid()) = player_b);
CREATE POLICY games_start ON public.games FOR INSERT TO authenticated
  WITH CHECK (
    player_a = (select auth.uid()) AND status = 'active' AND winner IS NULL AND turn = player_a
    AND EXISTS (SELECT 1 FROM public.conversations c WHERE c.id = games.conversation_id
      AND ((c.user_a = games.player_a AND c.user_b = games.player_b) OR (c.user_b = games.player_a AND c.user_a = games.player_b))
      AND NOT public.blocked_between(c.user_a, c.user_b))
  );
CREATE POLICY games_play ON public.games FOR UPDATE TO authenticated
  USING ((select auth.uid()) = player_a OR (select auth.uid()) = player_b)
  WITH CHECK ((select auth.uid()) = player_a OR (select auth.uid()) = player_b);

CREATE OR REPLACE FUNCTION public.guard_game() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE me uuid := auth.uid();
BEGIN
  IF me IS NULL THEN RETURN NEW; END IF;
  IF OLD.status <> 'active' THEN RAISE EXCEPTION 'This game is already over.'; END IF;
  IF NEW.conversation_id <> OLD.conversation_id OR NEW.kind <> OLD.kind OR NEW.player_a <> OLD.player_a OR NEW.player_b <> OLD.player_b OR NEW.created_at <> OLD.created_at THEN
    RAISE EXCEPTION 'Only the board can change.';
  END IF;
  IF NEW.winner IS NOT NULL AND NEW.winner NOT IN (OLD.player_a, OLD.player_b) THEN RAISE EXCEPTION 'Winner must be a player.'; END IF;
  IF NEW.status = 'resigned' THEN
    IF NEW.state IS DISTINCT FROM OLD.state OR NEW.winner IS NULL OR NEW.winner = me THEN RAISE EXCEPTION 'Resigning gives the win to the other player.'; END IF;
  ELSE
    IF OLD.turn <> me THEN RAISE EXCEPTION 'It is not your turn.'; END IF;
    IF NEW.state IS NOT DISTINCT FROM OLD.state THEN RAISE EXCEPTION 'Make a move first.'; END IF;
    IF NEW.status = 'active' AND (NEW.turn = me OR NEW.turn NOT IN (OLD.player_a, OLD.player_b) OR NEW.winner IS NOT NULL) THEN RAISE EXCEPTION 'The turn must pass to the other player.'; END IF;
    IF NEW.status = 'won' AND NEW.winner IS DISTINCT FROM me THEN RAISE EXCEPTION 'Only the player who moved can win.'; END IF;
    IF NEW.status = 'draw' AND NEW.winner IS NOT NULL THEN RAISE EXCEPTION 'A draw has no winner.'; END IF;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER guard_game BEFORE UPDATE ON public.games FOR EACH ROW EXECUTE FUNCTION public.guard_game();

ALTER PUBLICATION supabase_realtime ADD TABLE public.games;