// Chess pieces drawn for Wavelo as SVG, so they look the same on every phone and computer
// (the old text symbols depended on the device's fonts).
type Kind = 'k' | 'q' | 'r' | 'b' | 'n' | 'p';
const BASE = 'M9.5 35.5v-2.2c0-1.3 1-2.3 2.3-2.3h16.4c1.3 0 2.3 1 2.3 2.3v2.2z';
// Each piece: filled shapes (d), round knobs (dots) and thin detail lines (lines).
const SHAPES: Record<Kind, { d: string[]; dots?: [number, number, number][]; lines?: string }> = {
  p: { d: ['M14.5 31c.3-5 3-7.5 3.3-12h4.4c.3 4.5 3 7 3.3 12z', 'M14.3 19.2c0-1 .8-1.7 1.7-1.7h8c.9 0 1.7.7 1.7 1.7s-.8 1.6-1.7 1.6h-8c-.9 0-1.7-.7-1.7-1.6z'], dots: [[20, 12, 5.2]] },
  r: { d: ['M12.5 31l1.2-13.5h12.6L27.5 31z', 'M11 18V8.5h4.2v3h2.9v-3h3.8v3h2.9v-3H29V18z'], lines: 'M13.4 21.5h13.2' },
  b: { d: ['M15 31l2-8.5h6l2 8.5z', 'M20 7.5c6 4.6 7 10.3 3.6 15h-7.2C13 17.8 14 12.1 20 7.5z', 'M15 23.3c0-.9.7-1.6 1.6-1.6h6.8c.9 0 1.6.7 1.6 1.6s-.7 1.6-1.6 1.6h-6.8c-.9 0-1.6-.7-1.6-1.6z'], dots: [[20, 5.6, 2]], lines: 'M22 11.5l-3.5 4.5' },
  n: { d: ['M13.5 31c-.3-6.2 5.3-8.4 4.8-13.2l-4.3 2.9c-1.2.8-2.8.5-3.6-.7-.6-.9-.6-2 0-2.9l5.5-8 .9-4.6 3.4 3.1c6.6 1.2 9.6 7.4 8.3 23.4z'], dots: [[17.3, 12.6, 1.1]], lines: 'M24.5 12.5c2.3 3.4 2.8 8.5 2.2 14.5' },
  q: { d: ['M12.5 31L8 14.5l5.6 6.5L14.5 10.5l4 9.8L20 9l1.5 11.3 4-9.8.9 10.5L32 14.5 27.5 31z'], dots: [[8, 13, 2], [14.5, 9.3, 2], [20, 7.5, 2], [25.5, 9.3, 2], [32, 13, 2]], lines: 'M12.2 26.5h15.6' },
  k: { d: ['M13 31l-2.3-11.5c-1.3-5.8 5.8-8.3 9.3-3.5 3.5-4.8 10.6-2.3 9.3 3.5L27 31z', 'M18.8 3.5h2.4v2.6h2.8v2.4h-2.8v6.5h-2.4V8.5H16V6.1h2.8z'], lines: 'M12.2 26.5h15.6' },
};

export function ChessPiece({ type, color }: { type: string; color: 'w' | 'b' }) {
  const s = SHAPES[type as Kind];
  if (!s) return null;
  return (
    <svg className={`piece ${color}`} viewBox="0 0 40 40" aria-hidden="true">
      <g className="pc-body">
        {s.d.map((d) => <path key={d} d={d} />)}
        {s.dots?.map(([x, y, r]) => <circle key={`${x}-${y}`} cx={x} cy={y} r={r} />)}
        <path d={BASE} />
      </g>
      {s.lines && <path className="pc-line" d={s.lines} />}
    </svg>
  );
}
