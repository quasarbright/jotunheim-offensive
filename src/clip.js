// A piece of a run: a list of steps, each a list of kinds and a list of numbers, and what those mean. film.js writes them and shows them again,
// squeeze.js makes them small. Nothing else is in here, so the worker that saves them has little to load.
export const KINDS = 18, TAKES = [0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 3, 4, 2, 2, 1, 1, 2, 2]; // the kinds, in the order film.js names them, and how many numbers each comes with
export class Clip {
  constructor({ steps, words, shapes, town, keys = [], shots = [], marks = [] }) { Object.assign(this, { steps, words, shapes, town, keys, shots, marks }); }
  get length() { return this.steps.length; }
  // Which words and shapes one step needs.
  used(i) { const { kinds, nums } = this.steps[i], words = new Set(), shapes = new Set(); let n = 0; for (const k of kinds) { if (k === 9) words.add(nums[n]); if (k === 13) shapes.add(nums[n + 1]); n += TAKES[k]; } return { words: [...words], shapes: [...shapes] }; }
}
