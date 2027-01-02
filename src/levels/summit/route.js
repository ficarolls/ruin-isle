import { maxSpeech } from './choice.js';

// A checkpoint always has a real island landing. The summit keeps only durable beats.
export const landing = { x: -58, z: -249, y: 3.5, support: 0 };
export const at = {
  camp: 108, wave1: 72, wave2: 42, king: 11, lantern: 3, crown: 3,
  ascent: -10, halden: -53, let: -53, dawn: -51, epilogue: -175, credits: -175
};
export const spans = run => (run.lit?.length ?? 0) - Number(run.tale?.memory === 4);
export const open = run => spans(run) === 4 && run.tale.phase === 'bridge' && run.tale.hunt === 'done';
export const byFoot = run => open(run) && !run.hero.air && !run.film &&
  Math.abs(run.hero.x + 58) <= 2 && run.hero.z >= -255 && run.hero.z <= -251 && run.hero.y < 5;

export function route(save) {
  const p = save.parts.summit;
  if (!p) return save.tale.phase === 'temple' ? null : { level: 'isle', part: save.part };
  const { step, story: s } = p;
  if (!s || !Object.hasOwn(at, step) || save.part !== 'hearth' || !save.parts.hearth ||
      p.done || p.anchor || spans(save) !== 4 || (step === 'camp' ? !open(save) : save.tale.phase !== 'temple' || !save.tale.mended) ||
      !Number.isInteger(s.n) || s.n < 0 || s.n > 4 ||
      s.speech !== undefined && (step !== 'let' && step !== 'dawn' ||
        !Number.isInteger(s.speech) || s.speech < 0 || s.speech > maxSpeech) ||
      step !== 'let' && s.n !== (['dawn', 'epilogue', 'credits'].includes(step) ? 4 : 0) ||
      !Array.isArray(s.met) || s.met.length > 4 || s.met.some(id => id !== 'alone' && !['odd','pip','dorn','mirel'].includes(id)) ||
      typeof s.introduced !== 'boolean' || typeof s.nib !== 'boolean' || s.nib && save.friends.nib === 'gone' ||
      !Number.isInteger(s.offer) || s.offer < 0 || s.offer > 600 ||
      s.offer && (!['king', 'halden'].includes(step) || !save.tale.fights[step]?.defeats)) return null;
  const z = at[step], home = z === -175;
  return { level: home ? 'isle' : 'summit', part: home ? 'hearth' : 'summit', step,
    anchor: { x: 0, z, y: home ? undefined : z < -50 ? 18 : 0, support: 0 } };
}
