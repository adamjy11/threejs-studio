import { oceanLighthouseScene } from './oceanLighthouse.js';

export const SCENES = [
  oceanLighthouseScene,
];

export function getSceneById(id) {
  return SCENES.find((s) => s.id === id) || SCENES[0];
}
