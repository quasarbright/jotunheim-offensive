// Makes a clip small away from the game, so keeping one never costs a frame.
import { Clip } from './clip.js';
import { press, write } from './squeeze.js';
onmessage = async ({ data: { id, clip, about, end, line, text: said } }) => {
  try { const c = new Clip(clip), [bytes, text] = await Promise.all([press(c, about), said ?? write(c, { about, end }, line)]); postMessage({ id, bytes, text }); } catch (e) { postMessage({ id, error: String(e && e.stack || e) }); }
};
