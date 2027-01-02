import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { VoiceRecorder } from '@/nova/VoiceMemo';

vi.mock('@/nova/lib', () => ({ getPrefs: () => ({}), errText: (error: Error) => error.message }));

class Recorder {
  static isTypeSupported = () => true;
  state = 'inactive'; mimeType = 'audio/webm;codecs=opus';
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: (() => void) | null = null;
  start() { this.state = 'recording'; }
  stop() {
    this.state = 'inactive';
    this.ondataavailable?.({ data: new Blob(['voice'], { type: this.mimeType }) });
    queueMicrotask(() => this.onstop?.());
  }
}

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });

function setup(disabled = false) {
  const track = { stop: vi.fn() };
  const getUserMedia = vi.fn().mockResolvedValue({ getTracks: () => [track] });
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
  vi.stubGlobal('MediaRecorder', Recorder);
  const onReady = vi.fn(), onError = vi.fn(), onActive = vi.fn();
  const view = render(<VoiceRecorder disabled={disabled} onReady={onReady} onError={onError} onActive={onActive} />);
  return { track, getUserMedia, onReady, onError, onActive, ...view };
}

describe('voice memo recording controls', () => {
  it('stops capture and prepares a file only after stop, without sending automatically', async () => {
    const ctx = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Record voice memo' }));
    await screen.findByText('Recording 0:00');
    expect(ctx.onReady).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Stop recording' }));
    await waitFor(() => expect(ctx.onReady).toHaveBeenCalledOnce());
    expect(ctx.onReady.mock.calls[0]?.[0]).toBeInstanceOf(File);
    expect(ctx.track.stop).toHaveBeenCalled();
    expect(ctx.onActive).toHaveBeenLastCalledWith(false);
  });
  it('discards a recording without creating a pending memo', async () => {
    const ctx = setup(); fireEvent.click(screen.getByRole('button', { name: 'Record voice memo' }));
    await screen.findByText('Recording 0:00');
    fireEvent.click(screen.getByRole('button', { name: 'Discard recording' }));
    await screen.findByRole('button', { name: 'Record voice memo' });
    expect(ctx.onReady).not.toHaveBeenCalled(); expect(ctx.track.stop).toHaveBeenCalled();
  });
  it('shows denied microphone access and enables trying again', async () => {
    const ctx = setup(); ctx.getUserMedia.mockRejectedValue(new DOMException('Denied', 'NotAllowedError'));
    fireEvent.click(screen.getByRole('button', { name: 'Record voice memo' }));
    await waitFor(() => expect(ctx.onError).toHaveBeenCalledWith(expect.stringContaining('denied')));
    expect(screen.getByRole('button', { name: 'Record voice memo' })).toBeEnabled();
    expect(ctx.onActive).toHaveBeenLastCalledWith(false);
  });
  it('does not request the microphone when attachments are disabled', () => {
    const ctx = setup(true); fireEvent.click(screen.getByRole('button', { name: 'Record voice memo' }));
    expect(ctx.getUserMedia).not.toHaveBeenCalled();
  });
  it('releases a late microphone permission when the chat closes', async () => {
    const ctx = setup(); let resolve!: (stream: { getTracks: () => typeof ctx.track[] }) => void;
    ctx.getUserMedia.mockReturnValue(new Promise((done) => { resolve = done; }));
    fireEvent.click(screen.getByRole('button', { name: 'Record voice memo' })); ctx.unmount();
    await act(async () => { resolve({ getTracks: () => [ctx.track] }); });
    expect(ctx.track.stop).toHaveBeenCalled(); expect(ctx.onReady).not.toHaveBeenCalled();
  });
  it('stops a memo automatically after five minutes', async () => {
    vi.useFakeTimers(); const ctx = setup();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Record voice memo' })); });
    await act(async () => { vi.advanceTimersByTime(300_000); });
    expect(ctx.onReady).toHaveBeenCalledOnce(); expect(ctx.track.stop).toHaveBeenCalled();
  });
});