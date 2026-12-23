import { kineticAtelierScene } from './kineticAtelier.js';
import { tslWaveFieldScene } from './tslWaveField.js';

// Register every dynamic web scene / theme module here.
// When you decide on a new theme, create src/scenes/<theme>.js and add it to this array.
export const SCENES = [
  kineticAtelierScene,
  tslWaveFieldScene,
];

export function getSceneById(id) {
  return SCENES.find((s) => s.id === id) || SCENES[0];
}
