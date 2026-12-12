import { ReactNode, useState } from 'react';
import { Emoji } from './emojis';

// Small, safe formatter: no HTML is ever injected, everything is rendered as React nodes.
const INLINE = /(`[^`\n]+`)|(\*\*[^*\n]+?\*\*)|(~~[^~\n]+?~~)|(\|\|[^|\n]+?\|\|)|(\*[^*\n]+?\*|\b_[^_\n]+?_\b)|(https?:\/\/[^\s<]+)|(@everyone|@[A-Za-z0-9_]{3,20})|(:nv_[a-z]+:)/g;

function Spoiler({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return <span className={`spoiler${open ? ' open' : ''}`} onClick={() => setOpen(true)}>{children}</span>;
}

function inline(text: string, me: string, depth = 0): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0; let k = 0;
  for (const m of text.matchAll(INLINE)) {
    const i = m.index ?? 0;
    if (i > last) out.push(text.slice(last, i));
    const s = m[0]; const key = `${depth}-${k++}`;
    if (m[1]) out.push(<code key={key}>{s.slice(1, -1)}</code>);
    else if (m[2]) out.push(<strong key={key}>{depth < 3 ? inline(s.slice(2, -2), me, depth + 1) : s.slice(2, -2)}</strong>);
    else if (m[3]) out.push(<s key={key}>{depth < 3 ? inline(s.slice(2, -2), me, depth + 1) : s.slice(2, -2)}</s>);
    else if (m[4]) out.push(<Spoiler key={key}>{s.slice(2, -2)}</Spoiler>);
    else if (m[5]) out.push(<em key={key}>{depth < 3 ? inline(s.slice(1, -1), me, depth + 1) : s.slice(1, -1)}</em>);
    else if (m[6]) {
      const url = s.replace(/[.,;:!?)]+$/, '');
      out.push(<a key={key} href={url} target="_blank" rel="noreferrer noopener">{url}</a>);
      if (url.length < s.length) out.push(s.slice(url.length));
    } else if (m[8]) out.push(<Emoji key={key} code={s} />);
    else out.push(<span key={key} className={`mention${s.slice(1).toLowerCase() === me.toLowerCase() || s === '@everyone' ? ' me' : ''}`}>{s}</span>);
    last = i + s.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function renderBody(body: string, me: string): ReactNode[] {
  const parts: ReactNode[] = [];
  let last = 0; let k = 0;
  for (const m of body.matchAll(/```([\s\S]*?)```/g)) {
    const i = m.index ?? 0;
    if (i > last) parts.push(<span key={`t${k++}`}>{inline(body.slice(last, i), me)}</span>);
    parts.push(<pre key={`c${k++}`}><code>{(m[1] ?? '').replace(/^\w*\n/, '').replace(/^\n|\n$/g, '')}</code></pre>);
    last = i + m[0].length;
  }
  if (last < body.length) parts.push(<span key={`t${k++}`}>{inline(body.slice(last), me)}</span>);
  return parts;
}
