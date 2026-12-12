import { PointerEvent, useEffect, useMemo, useRef, useState } from 'react';
import { IconClose, IconRotate } from './icons';
import { errText } from './lib';

const PREVIEW = 320;
const EXPORT = 512;

type Offset = { x: number; y: number };

function draw(canvas: HTMLCanvasElement, image: HTMLImageElement, zoom: number, rotation: number, offset: Offset) {
  const size = canvas.width;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const angle = rotation * Math.PI / 180;
  const cos = Math.abs(Math.cos(angle));
  const sin = Math.abs(Math.sin(angle));
  const rotatedW = image.naturalWidth * cos + image.naturalHeight * sin;
  const rotatedH = image.naturalWidth * sin + image.naturalHeight * cos;
  const scale = Math.max(size / rotatedW, size / rotatedH) * zoom;
  const maxX = Math.max(0, (rotatedW * scale - size) / 2);
  const maxY = Math.max(0, (rotatedH * scale - size) / 2);
  const x = Math.max(-maxX, Math.min(maxX, offset.x));
  const y = Math.max(-maxY, Math.min(maxY, offset.y));
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = '#151612';
  ctx.fillRect(0, 0, size, size);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.save();
  ctx.translate(size / 2 + x, size / 2 + y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  ctx.drawImage(image, -image.naturalWidth / 2, -image.naturalHeight / 2);
  ctx.restore();
}

export default function AvatarCropper({ file, onCancel, onSave }: { file: File; onCancel: () => void; onSave: (blob: Blob) => Promise<void> }) {
  const url = useMemo(() => URL.createObjectURL(file), [file]);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [offset, setOffset] = useState<Offset>({ x: 0, y: 0 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; y: number; offset: Offset } | null>(null);

  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  useEffect(() => {
    if (image && canvas.current) draw(canvas.current, image, zoom, rotation, offset);
  }, [image, zoom, rotation, offset]);

  function start(e: PointerEvent<HTMLCanvasElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, offset };
  }
  function move(e: PointerEvent<HTMLCanvasElement>) {
    const start = drag.current;
    if (!start) return;
    const ratio = PREVIEW / e.currentTarget.getBoundingClientRect().width;
    setOffset({ x: start.offset.x + (e.clientX - start.x) * ratio, y: start.offset.y + (e.clientY - start.y) * ratio });
  }
  function rotate() { setRotation((r) => (r + 90) % 360); setOffset({ x: 0, y: 0 }); }
  async function save() {
    if (!image) return;
    setBusy(true); setError('');
    try {
      const out = document.createElement('canvas');
      out.width = EXPORT; out.height = EXPORT;
      draw(out, image, zoom, rotation, { x: offset.x * EXPORT / PREVIEW, y: offset.y * EXPORT / PREVIEW });
      const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, 'image/webp', 0.94));
      if (!blob) throw new Error('The edited image could not be created.');
      await onSave(blob);
    } catch (e) { setError(errText(e)); setBusy(false); }
  }

  return (
    <div className="scrim crop-scrim" role="dialog" aria-label="Edit profile picture">
      <div className="cropper">
        <header><div><b>Edit profile picture</b><small>Drag to position. The square export stays sharp at every size.</small></div><button className="icon-btn" aria-label="Cancel editing" onClick={onCancel}><IconClose /></button></header>
        <div className="crop-stage">
          <canvas ref={canvas} width={PREVIEW} height={PREVIEW} aria-label="Profile picture crop preview" onPointerDown={start} onPointerMove={move} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }} />
          {!image && <img className="crop-loader" src={url} alt="Selected upload" onLoad={(e) => setImage(e.currentTarget)} />}
          {image && <img className="crop-source" src={url} alt="" />}
        </div>
        <div className="crop-controls">
          <label>Zoom <span>{Math.round(zoom * 100)}%</span><input type="range" min="1" max="4" step="0.01" value={zoom} onChange={(e) => setZoom(Number(e.target.value))} /></label>
          <button type="button" onClick={rotate}><IconRotate /> Rotate 90°</button>
        </div>
        {error && <p role="alert">{error}</p>}
        <footer><button onClick={onCancel}>Cancel</button><button className="primary" disabled={!image || busy} onClick={save}>{busy ? 'Saving…' : 'Save profile picture'}</button></footer>
      </div>
    </div>
  );
}
