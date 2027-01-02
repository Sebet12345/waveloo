import { useEffect, useRef, useState } from 'react';
import { IconMic, IconTrash } from './icons';
import { errText, getPrefs } from './lib';
import { MAX_VOICE_BYTES, MAX_VOICE_SECONDS, voiceFile, voiceTime, voiceType } from './voiceMemo';

export function VoiceRecorder({ disabled, onReady, onError, onActive }: {
  disabled: boolean; onReady: (file: File) => void; onError: (error: string) => void; onActive: (active: boolean) => void;
}) {
  const [state, setState] = useState<'idle' | 'starting' | 'recording' | 'stopping'>('idle');
  const [seconds, setSeconds] = useState(0);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const generation = useRef(0);
  const discard = useRef(false);

  function release() {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
  }
  useEffect(() => () => {
    generation.current++;
    discard.current = true;
    if (recorder.current?.state === 'recording') recorder.current.stop();
    release();
  }, []);

  function stop(cancel = false) {
    discard.current = cancel;
    if (recorder.current?.state === 'recording') {
      setState('stopping');
      recorder.current.stop();
      release();
    }
  }

  async function start() {
    if (disabled || state !== 'idle') return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      onError('Voice recording is not supported here. Please use a recent browser on HTTPS.'); return;
    }
    const id = ++generation.current;
    setState('starting'); onActive(true); discard.current = false; setSeconds(0);
    try {
      const mic = getPrefs().mic;
      const audio = await navigator.mediaDevices.getUserMedia({ audio: mic ? { deviceId: { ideal: mic } } : true });
      if (id !== generation.current) { audio.getTracks().forEach((track) => track.stop()); return; }
      stream.current = audio;
      const mimeType = voiceType((type) => MediaRecorder.isTypeSupported(type));
      const rec = new MediaRecorder(audio, mimeType ? { mimeType, audioBitsPerSecond: 64000 } : undefined);
      recorder.current = rec;
      const chunks: Blob[] = []; let bytes = 0;
      rec.ondataavailable = (event) => {
        if (event.data.size) { chunks.push(event.data); bytes += event.data.size; }
        if (bytes > MAX_VOICE_BYTES && rec.state === 'recording') {
          discard.current = true; onError('The recording is too large. Please record a shorter memo.'); stop(true);
        }
      };
      rec.onerror = () => { discard.current = true; onError('Recording failed. Please try again.'); stop(true); };
      rec.onstop = () => {
        release(); recorder.current = null;
        if (id !== generation.current) return;
        setState('idle'); onActive(false);
        if (!discard.current) {
          try { onReady(voiceFile(new Blob(chunks, { type: rec.mimeType || mimeType || 'audio/webm' }))); }
          catch (error) { onError(errText(error)); }
        }
      };
      rec.start(1000); setState('recording');
      const started = Date.now();
      timer.current = setInterval(() => {
        const elapsed = Math.floor((Date.now() - started) / 1000); setSeconds(elapsed);
        if (elapsed >= MAX_VOICE_SECONDS) stop();
      }, 250);
    } catch (error) {
      release();
      if (id !== generation.current) return;
      recorder.current = null; setState('idle'); onActive(false);
      onError(error instanceof DOMException && error.name === 'NotAllowedError'
        ? 'Microphone access was denied. Allow it in your browser and try again.' : `Could not record: ${errText(error)}`);
    }
  }

  return state === 'idle'
    ? <button type="button" className="icon-btn" title="Record voice memo" aria-label="Record voice memo" disabled={disabled} onClick={start}><IconMic /></button>
    : <div className="voice-recording">
        <span role="status">{state === 'starting' ? 'Opening microphone…' : state === 'stopping' ? 'Preparing voice memo…' : `Recording ${voiceTime(seconds)}`}</span>
        <button type="button" disabled={state !== 'recording'} onClick={() => stop()}>Stop recording</button>
        <button type="button" aria-label="Discard recording" disabled={state !== 'recording'} onClick={() => stop(true)}><IconTrash size={16} /></button>
      </div>;
}

export function VoicePreview({ file }: { file: File }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const next = URL.createObjectURL(file); setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return url ? <audio className="voice-player" controls preload="metadata" src={url} aria-label="Voice memo preview" /> : null;
}