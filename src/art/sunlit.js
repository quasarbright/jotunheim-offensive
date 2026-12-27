// The area round her that has live shadows.
import { V, UP } from '../math.js';

const side = V(), up = V();
export const WIDE = 150; // how many meters across it is
// Moves it to (x, z), but only ever by whole dots of the shadow picture. The dots lie across the light and not along the ground, so the steps are taken there. Any other step moves every edge by a part of a dot, and the shadows shiver as she flies.
export function follow(sun, way, x, z) {
  const at = sun.target.position.set(x, 0, z), dot = WIDE / sun.shadow.mapSize.x; side.crossVectors(UP, way).normalize(); up.crossVectors(way, side);
  for (const d of [side, up]) { const a = at.dot(d); at.addScaledVector(d, Math.round(a / dot) * dot - a); } sun.position.copy(at).addScaledVector(way, 170);
}
