import { useCallback, useEffect, useState } from 'react';
import type { Database, Json } from '@/integrations/supabase/types';
import { Profile, errText, supabase } from './lib';
import { CHESS_START, GAME_KINDS, GameKind, TTT_EMPTY, chessCells, chessInCheck, chessMove, chessTargets, gameLabel, tttMove, tttResult } from './games';
import { IconGame } from './icons';
import { Modal, Tabs } from './ui';

// Mini games in DMs. One row in the games table per game; both players watch it live.
type Game = Database['public']['Tables']['games']['Row'];
type State = { board?: string; fen?: string; last?: string[] };
const stateOf = (g: Game) => (g.state ?? {}) as State;
const GLYPH: Record<string, string> = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
const PIECE: Record<string, string> = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' };

function useGames(conversationId: string) {
  const [games, setGames] = useState<Game[]>([]);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    const { data, error: e } = await supabase.from('games').select('*').eq('conversation_id', conversationId).order('created_at', { ascending: false }).limit(20);
    if (e) setError(errText(e)); else { setError(''); setGames(data); }
  }, [conversationId]);
  const merge = useCallback((g: Game) => setGames((old) => {
    const known = old.find((x) => x.id === g.id);
    if (known && Date.parse(known.updated_at) > Date.parse(g.updated_at)) return old;
    return [g, ...old.filter((x) => x.id !== g.id)].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  }), []);
  useEffect(() => {
    void load();
    const filter = `conversation_id=eq.${conversationId}`;
    const ch = supabase.channel(`games-${conversationId}-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'games', filter }, (e) => merge(e.new as Game))
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'games', filter }, (e) => merge(e.new as Game))
      .subscribe();
    window.addEventListener('focus', load);
    return () => { window.removeEventListener('focus', load); void supabase.removeChannel(ch); };
  }, [conversationId, load, merge]);
  return { games, error, merge };
}

function TicTacToe({ board, canMove, onMove }: { board: string; canMove: boolean; onMove: (i: number) => void }) {
  return (
    <div className="ttt" role="group" aria-label="Tic Tac Toe board">{board.split('').map((m, i) => (
      <button type="button" key={i} className={m.toLowerCase()} aria-label={`Cell ${i + 1}${m === '-' ? '' : ` ${m}`}`} disabled={!canMove || m !== '-'} onClick={() => onMove(i)}>{m === '-' ? '' : m}</button>
    ))}</div>
  );
}

function ChessBoard({ fen, last, white, canMove, onMove }: { fen: string; last: string[]; white: boolean; canMove: boolean; onMove: (from: string, to: string) => void }) {
  const [sel, setSel] = useState<string | null>(null);
  useEffect(() => setSel(null), [fen]);
  const mine = white ? 'w' : 'b';
  const targets = sel ? chessTargets(fen, sel) : [];
  function tap(square: string, own: boolean) {
    if (!canMove) return;
    if (sel && targets.includes(square)) { onMove(sel, square); setSel(null); return; }
    setSel(own && sel !== square ? square : null);
  }
  return (
    <div className="chess" role="group" aria-label="Chess board">{chessCells(fen, !white).map(({ square, piece }) => {
      const dark = (square.charCodeAt(0) - 97 + Number(square[1])) % 2 === 1;
      const cls = [dark ? 'd' : 'l', piece?.color ?? '', sel === square ? 'sel' : '', targets.includes(square) ? 'tgt' : '', last.includes(square) ? 'last' : ''].filter(Boolean).join(' ');
      return (
        <button type="button" key={square} className={cls} disabled={!canMove} onClick={() => tap(square, piece?.color === mine)}
          aria-label={`${square}${piece ? ` ${piece.color === 'w' ? 'white' : 'black'} ${PIECE[piece.type] ?? ''}` : ''}`}>{piece ? GLYPH[piece.type] : ''}</button>
      );
    })}</div>
  );
}

export function GamesButton({ me, conversationId, peer, canStart }: { me: Profile; conversationId: string; peer: Profile; canStart: boolean }) {
  const { games, error, merge } = useGames(conversationId);
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<string>('Tic Tac Toe');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const kind: GameKind = GAME_KINDS.find(([, l]) => l === tab)?.[0] ?? 'tictactoe';
  const game = games.find((g) => g.kind === kind);
  const myTurnSomewhere = games.some((g) => g.status === 'active' && g.turn === me.id);

  async function run(fn: () => Promise<void>) {
    setBusy(true); setNote('');
    try { await fn(); } catch (e) { setNote(errText(e)); }
    setBusy(false);
  }
  const start = () => run(async () => {
    const state: State = kind === 'chess' ? { fen: CHESS_START } : { board: TTT_EMPTY };
    const { data, error: e } = await supabase.from('games').insert({ conversation_id: conversationId, kind, player_b: peer.id, turn: me.id, state: state as NonNullable<Json> }).select().single();
    if (e) throw new Error(e.code === '23505' ? 'There is already a running game of this kind.' : e.message);
    merge(data);
    await supabase.from('messages').insert({ conversation_id: conversationId, body: `🎮 I started a game of ${gameLabel(kind)}. Tap the game button at the top of this chat to play!`, attachments: [], reply_to: null });
  });
  const save = (g: Game, patch: { state?: State; turn?: string; status?: string; winner?: string | null }) => run(async () => {
    const { state, ...rest } = patch;
    const { data, error: e } = await supabase.from('games').update({ ...rest, ...(state ? { state: state as NonNullable<Json> } : {}) }).eq('id', g.id).select().single();
    if (e) throw e;
    merge(data);
  });
  const other = (g: Game) => (g.player_a === me.id ? g.player_b : g.player_a);
  function moveTtt(g: Game, i: number) {
    const board = tttMove(stateOf(g).board ?? TTT_EMPTY, i, g.player_a === me.id ? 'X' : 'O');
    if (!board) return;
    const r = tttResult(board);
    void save(g, r === 'draw' ? { state: { board }, status: 'draw' } : r ? { state: { board }, status: 'won', winner: me.id } : { state: { board }, turn: other(g) });
  }
  function moveChess(g: Game, from: string, to: string) {
    const out = chessMove(stateOf(g).fen ?? CHESS_START, from, to);
    if (!out) return;
    const state = { fen: out.fen, last: [from, to] };
    void save(g, out.result === 'draw' ? { state, status: 'draw' } : out.result ? { state, status: 'won', winner: me.id } : { state, turn: other(g) });
  }

  function statusLine(g: Game) {
    if (g.status === 'draw') return 'Draw!';
    if (g.status === 'won') return g.winner === me.id ? 'You won! 🎉' : `${peer.display_name} won.`;
    if (g.status === 'resigned') return g.winner === me.id ? `${peer.display_name} gave up. You won! 🎉` : 'You gave up.';
    const check = g.kind === 'chess' && chessInCheck(stateOf(g).fen ?? CHESS_START) ? ' Check!' : '';
    return (g.turn === me.id ? 'Your turn.' : `Waiting for ${peer.display_name}…`) + check;
  }
  const active = game?.status === 'active';
  const iAmFirst = game?.player_a === me.id;

  return (
    <>
      <button className="icon-btn game-btn" title="Games" aria-label={myTurnSomewhere ? 'Games (your turn)' : 'Games'} onClick={() => { setNote(''); setOpen(true); }}><IconGame />{myTurnSomewhere && <i />}</button>
      {open && (
        <Modal title={`Games with ${peer.display_name}`} onClose={() => setOpen(false)}>
          <Tabs tabs={GAME_KINDS.map(([, l]) => l)} value={tab} onChange={(t) => { setTab(t); setNote(''); }} />
          <div className="game">
            {game ? <>
              <p role="status"><b>{statusLine(game)}</b><br /><small>You play {game.kind === 'chess' ? (iAmFirst ? 'white' : 'black') : (iAmFirst ? 'X' : 'O')}.</small></p>
              {game.kind === 'chess'
                ? <ChessBoard fen={stateOf(game).fen ?? CHESS_START} last={stateOf(game).last ?? []} white={iAmFirst} canMove={active && !busy && game.turn === me.id} onMove={(f, t) => moveChess(game, f, t)} />
                : <TicTacToe board={stateOf(game).board ?? TTT_EMPTY} canMove={active && !busy && game.turn === me.id} onMove={(i) => moveTtt(game, i)} />}
            </> : <p>No game of {gameLabel(kind)} yet.</p>}
            <div className="row-btns">
              {active && game ? <button type="button" disabled={busy} onClick={() => save(game, { status: 'resigned', winner: other(game) })}>Give up</button>
                : <button type="button" className="primary" disabled={busy || !canStart} onClick={start}>{game ? 'Play again' : `Start ${gameLabel(kind)}`}</button>}
            </div>
            {(note || error) && <p role="alert">{note || error}</p>}
          </div>
        </Modal>
      )}
    </>
  );
}
