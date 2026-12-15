import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FRAMES } from '@/nova/frames';
import { BANNER_FX, CARD_STYLES, NAME_EFFECTS, NAME_FONTS } from '@/nova/lib';

// The database only saves style ids in this format. Anything else makes "Save profile" fail.
const ID = /^[a-z0-9_-]{1,40}$/;

describe('profile style ids can be saved', () => {
  it('every frame id is valid and unique', () => {
    const ids = FRAMES.map((f) => f.id);
    for (const id of ids) expect(id).toMatch(ID);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('every picture frame has its file in public/', () => {
    for (const f of FRAMES) if (f.img) expect(existsSync(`public${f.img}`), f.img).toBe(true);
  });
  it('name effects, fonts, banner effects and card styles are valid', () => {
    for (const [id] of [...NAME_EFFECTS, ...NAME_FONTS, ...BANNER_FX, ...CARD_STYLES]) expect(id).toMatch(ID);
  });
});
