// Pure rules for the DM mini games. Tested in src/test/games.test.ts.
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';

export type GameKind = 'tictactoe' | 'chess';
export const GAME_KINDS: [GameKind, string][] = [['tictactoe', 'Tic Tac Toe'], ['chess', 'Chess']];
export const gameLabel = (k: string) => GAME_KINDS.find(([x]) => x === k)?.[1] ?? k;

// ---- Tic Tac Toe: the board is 9 characters, '-' = empty. The player who started is X and moves first.
export type Mark = 'X' | 'O';
export const TTT_EMPTY = '---------';
const LINES: [number, number, number][] = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
export function tttResult(board: string): Mark | 'draw' | null {
  for (const [a, b, c] of LINES) {
    const m = board[a];
    if ((m === 'X' || m === 'O') && m === board[b] && m === board[c]) return m;
  }
  return board.includes('-') ? null : 'draw';
}
export function tttMove(board: string, i: number, mark: Mark): string | null {
  if (board.length !== 9 || !Number.isInteger(i) || i < 0 || i > 8 || board[i] !== '-' || tttResult(board)) return null;
  return board.slice(0, i) + mark + board.slice(i + 1);
}

// ---- Chess: the position is a FEN string; chess.js knows the rules. The player who started is white.
export const CHESS_START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
export type ChessOutcome = { fen: string; result: 'checkmate' | 'draw' | null; check: boolean };
export function chessMove(fen: string, from: string, to: string): ChessOutcome | null {
  try {
    const g = new Chess(fen);
    g.move({ from, to, promotion: 'q' }); // pawns always become a queen
    return { fen: g.fen(), result: g.isCheckmate() ? 'checkmate' : g.isDraw() ? 'draw' : null, check: g.isCheck() };
  } catch { return null; }
}
export function chessTargets(fen: string, from: string): string[] {
  try { return new Chess(fen).moves({ square: from as Square, verbose: true }).map((m) => m.to); } catch { return []; }
}
export type ChessCell = { square: string; piece: { type: PieceSymbol; color: Color } | null };
/** 64 cells, as seen by white (a8 first) or flipped for black. */
export function chessCells(fen: string, flip: boolean): ChessCell[] {
  const rows = new Chess(fen).board();
  const cells: ChessCell[] = [];
  rows.forEach((row, r) => row.forEach((p, f) => cells.push({ square: `${'abcdefgh'[f]}${8 - r}`, piece: p ? { type: p.type, color: p.color } : null })));
  return flip ? cells.reverse() : cells;
}
export const chessInCheck = (fen: string) => { try { return new Chess(fen).isCheck(); } catch { return false; } };
