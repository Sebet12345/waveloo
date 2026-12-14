import { describe, expect, it } from "vitest";
import { RELAY_AFTER_MS, fromBase64, muLawDecode, muLawEncode, needsRelay, stageOf, toBase64, videoAllowed } from "@/nova/callAudio";
import { wantsRingtone } from "@/nova/sounds";

describe("call fallback", () => {
  it("stays on the direct connection once it is connected", () => {
    expect(needsRelay("connected", 60_000)).toBe(false);
  });
  it("gives the direct connection 5 seconds before using the Wavelo relay", () => {
    expect(needsRelay("connecting", RELAY_AFTER_MS - 1)).toBe(false);
    expect(needsRelay("connecting", RELAY_AFTER_MS)).toBe(true);
    expect(needsRelay("new", RELAY_AFTER_MS)).toBe(true);
    expect(needsRelay("disconnected", RELAY_AFTER_MS)).toBe(true);
  });
  it("switches to the relay right away when the direct connection failed", () => {
    expect(needsRelay("failed", 0)).toBe(true);
  });
});

describe("relay sound", () => {
  it("survives encoding, sending as text and decoding", () => {
    const tone = Float32Array.from({ length: 1920 }, (_, i) => 0.5 * Math.sin((2 * Math.PI * 440 * i) / 16000));
    const back = muLawDecode(fromBase64(toBase64(muLawEncode(tone))));
    expect(back.length).toBe(tone.length);
    const worst = tone.reduce((m, v, i) => Math.max(m, Math.abs(v - (back[i] ?? 0))), 0);
    expect(worst).toBeLessThan(0.02);
  });
  it("keeps silence silent", () => {
    const back = muLawDecode(muLawEncode(new Float32Array(100)));
    expect(Math.max(...back.map(Math.abs))).toBeLessThan(0.001);
  });
});

describe("ringtone", () => {
  it("rings for an incoming call", () => {
    expect(wantsRingtone({ status: "online", volume: 0.6 })).toBe(true);
    expect(wantsRingtone({ status: "idle", volume: 0.05 })).toBe(true);
  });
  it("stays silent on Do not disturb and at volume zero", () => {
    expect(wantsRingtone({ status: "dnd", volume: 0.6 })).toBe(false);
    expect(wantsRingtone({ status: "online", volume: 0 })).toBe(false);
  });
});

describe("video and screen sharing", () => {
  it("are only allowed on the direct connection, never on the relay", () => {
    expect(videoAllowed("connected")).toBe(true);
    for (const st of ["new", "connecting", "disconnected", "failed"]) expect(videoAllowed(st)).toBe(false);
  });
  it("puts the other person's screen in the big picture before their camera", () => {
    expect(stageOf({ peerScreen: true, peerCam: true, screen: true })).toBe("peerScreen");
    expect(stageOf({ peerScreen: false, peerCam: true, screen: true })).toBe("peerCam");
  });
  it("shows your own shared screen big only when the other person shows nothing", () => {
    expect(stageOf({ peerScreen: false, peerCam: false, screen: true })).toBe("screen");
    expect(stageOf({ peerScreen: false, peerCam: false, screen: false })).toBe(null);
  });
});
