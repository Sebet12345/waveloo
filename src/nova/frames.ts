// ===== Profilrahmen / avatar frames =====
// HOW TO ADD A NEW FRAME (no database change needed):
//  A) Picture frame (easiest): put a square PNG or SVG with a see-through middle into public/frames/
//     and add ONE line to IMAGE_FRAMES below, e.g.
//       { id: 'dragon', label: 'Dragon', img: '/frames/dragon.png' },
//     Optional: scale (default 1.3) makes the picture bigger or smaller around the avatar.
//  B) CSS frame: add ['myid', 'My label'] to CSS_FRAMES and a `.frame.fr-myid::before{...}` rule in style.css.
// Rules for the id: only lowercase letters, digits, - and _ (max 40), and never reuse or rename an id
// that people already picked. src/test/frames.test.ts checks this.
export type FrameDef = { id: string; label: string; img?: string; scale?: number };

export const IMAGE_FRAMES: FrameDef[] = [
  { id: 'starring', label: 'Star ring', img: '/frames/starring.svg' },
];

const CSS_FRAMES: [string, string][] = [['none', 'None'], ['clean', 'Thin ring'], ['ring', 'Solid ring'], ['sketch', 'Sketch'], ['hex', 'Hexagon'], ['spikes', 'Spikes'], ['gear', 'Gear'], ['sparkle', 'Sparkles'],
  ['cat', 'Cat ears'], ['bunny', 'Bunny ears'], ['horns', 'Horns'], ['angel', 'Angel wings'], ['bat', 'Bat wings'], ['crown', 'Crown'], ['halo', 'Halo'], ['headset', 'Headset'],
  ['santa', 'Santa hat'], ['witch', 'Witch hat'], ['party', 'Party hat'], ['laurel', 'Laurel'], ['flowers', 'Flowers'], ['hearts', 'Hearts'], ['snow', 'Snowflakes'],
  ['aura', 'Aura'], ['comet', 'Comet'], ['fireflies', 'Fireflies'], ['plasma', 'Plasma'], ['inferno', 'Inferno'], ['frost', 'Frost'], ['lightning', 'Lightning'], ['sakura', 'Sakura'], ['cosmos', 'Cosmos'], ['wingsangel', 'Angel wings (flap)'], ['wingsbat', 'Bat wings (flap)'], ['bubbles', 'Bubbles'], ['confetti', 'Confetti'], ['sonar', 'Sonar'], ['ember', 'Embers'],
  ['neonpulse', 'Neon pulse (animated)'], ['cyberpunk', 'Cyberpunk (animated)'], ['royal', 'Royal laurel + crown'], ['flamev2', 'Blazing flames (animated)'], ['diamond', 'Diamond (animated)'], ['pixel8', 'Pixel 8-bit (animated)'],
  // v7: illustrated frames (first 10 follow the frame colour, the rest keep their own colours)
  ['silvercrown', 'Crown ring + sparkles'], ['starduo', 'Twin ring + stars'], ['planetring', 'Planet ring'], ['chainring', 'Chain'], ['pixelheart', 'Pixel ring + heart'], ['leafring', 'Leaf wreath'], ['hudring', 'HUD ring'], ['bladering', 'Blade ring'], ['dripring', 'Slime drip + crown'], ['catneon', 'Neon cat ears'], ['violetflame', 'Violet flames (animated)'], ['goldwings', 'Golden wings + crown (animated)'], ['sakurabloom', 'Cherry blossoms'], ['demonhorns', 'Demon horns'], ['moonclouds', 'Moon & clouds'], ['icecrystal', 'Ice crystals'], ['vinemush', 'Vine & mushrooms'], ['magmarock', 'Lava rock (animated)'], ['ghostdrip', 'Ghost slime'], ['haloclouds', 'Halo & clouds'], ['ninjastar', 'Ninja stars (animated)'], ['creeperblock', 'Pixel grass block'], ['seawave', 'Ocean waves'], ['glitchring', 'Glitch ring (animated)'], ['thornwire', 'Barbed wire'], ['techoctagon', 'Neon octagon'], ['orbitstar', 'Orbit & star']];

export const FRAMES: FrameDef[] = [...CSS_FRAMES.map(([id, label]) => ({ id, label })), ...IMAGE_FRAMES];
export const frameById = (id: string | null | undefined): FrameDef | undefined => FRAMES.find((f) => f.id === id);
