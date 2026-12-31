// Where an animal's or a person's feet press the snow this tick, for `snow.stamp(a, b, r)`: the snow is half a meter deep, and hides any foot it isn't pressed under.
// `feet`: names of joints. `low`: how far off the ground a foot still presses, in meters.
export function prints(w, feet, r, low) {
  const was = w.down || {}, out = []; w.down = {}; if (w.up && w.up.y < 0.9) return out;
  for (const n of feet) { const at = w.joints[n]; if (at.y - w.pos.y > low) continue; const from = was[n] || at; w.down[n] = at; out.push({ a: from.distanceTo(at) < 4 * r ? from : at, b: at, r }); } return out;
}
