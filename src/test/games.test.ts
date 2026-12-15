import { describe, expect, it } from 'vitest';
import { CHESS_START, TTT_EMPTY, chessMove, chessTargets, tttMove, tttResult } from '@/nova/games';

describe('tic tac toe', () => {
  it('three in a row wins', () => {
    expect(tttResult('XXX-OO---')).toBe('X');
    expect(tttResult('O-X-O-X-O')).toBe('O');
  });
  it('a full board without a row is a draw, an open one is still running', () => {
    expect(tttResult('XOXXOOOXX')).toBe('draw');
    expect(tttResult(TTT_EMPTY)).toBeNull();
  });
  it('refuses taken cells and moves after the game is over', () => {
    expect(tttMove(TTT_EMPTY, 4, 'X')).toBe('----X----');
    expect(tttMove('----X----', 4, 'O')).toBeNull();
    expect(tttMove('XXX-OO---', 8, 'O')).toBeNull();
  });
});

describe('chess', () => {
  it('allows legal moves and refuses illegal ones', () => {
    expect(chessTargets(CHESS_START, 'e2').sort()).toEqual(['e3', 'e4']);
    expect(chessMove(CHESS_START, 'e2', 'e5')).toBeNull();
    expect(chessMove(CHESS_START, 'e7', 'e5')).toBeNull(); // black cannot move first
  });
  it('detects checkmate (fool’s mate)', () => {
    let fen = CHESS_START;
    for (const [from, to] of [['f2', 'f3'], ['e7', 'e5'], ['g2', 'g4']] as const) fen = chessMove(fen, from, to)!.fen;
    expect(chessMove(fen, 'd8', 'h4')).toMatchObject({ result: 'checkmate', check: true });
  });
  it('detects stalemate as a draw', () => {
    expect(chessMove('7k/8/5KQ1/8/8/8/8/8 w - - 0 1', 'g6', 'f7')).toMatchObject({ result: 'draw' });
  });
});
