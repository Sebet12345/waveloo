import { describe, expect, it } from "vitest";
import { createThrottle, wantsMessageSound, type SoundEvent } from "@/nova/sounds";

const base: SoundEvent = { own: false, dm: true, mention: false, chatOpen: false, status: "online", enabled: true };

describe("message sounds", () => {
  it("plays for a new DM and for a mention", () => {
    expect(wantsMessageSound(base)).toBe(true);
    expect(wantsMessageSound({ ...base, dm: false, mention: true })).toBe(true);
  });
  it("stays silent for channel messages without a mention", () => {
    expect(wantsMessageSound({ ...base, dm: false })).toBe(false);
  });
  it("stays silent for own messages", () => {
    expect(wantsMessageSound({ ...base, own: true })).toBe(false);
  });
  it("stays silent for the chat that is open", () => {
    expect(wantsMessageSound({ ...base, chatOpen: true })).toBe(false);
  });
  it("stays silent on Do not disturb and when sounds are off", () => {
    expect(wantsMessageSound({ ...base, status: "dnd" })).toBe(false);
    expect(wantsMessageSound({ ...base, enabled: false })).toBe(false);
  });
  it("lets at most one sound through every 2 seconds", () => {
    const allow = createThrottle();
    expect(allow(0)).toBe(true);
    expect(allow(500)).toBe(false);
    expect(allow(1999)).toBe(false);
    expect(allow(2000)).toBe(true);
  });
});
