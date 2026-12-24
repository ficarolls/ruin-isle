import { readCheckpoint } from '../sim.js';
import { FIRST } from './flow.js';
import { isPrologue } from '../levels/index.js';
import { newBook, readBook } from './book.js';
import { newMap, readMap } from './map.js';
import { LINES } from './words.js';

// One save for the whole browser: the last write wins (two tabs at once is a known issue).
export const SAVE_KEY = 'ruin-isle.save', RESUME_KEY = 'ruin-isle.resume';
const OLD_COUNT_KEY = 'ruin-isle.save-n';         // a write counter of an earlier build: removed on the next write

const empty = () => ({ seen: false, checkpoint: null });

function meadowCheckpoint(value) {
  const saved = readCheckpoint(value);
  return saved?.level === 'meadow' ? saved : null;
}

function decode(raw) {
  if (typeof raw !== 'string' || raw.length > 64 * 1024) return empty();
  let value;
  try { value = JSON.parse(raw); } catch { return empty(); }
  // A save of the isle (version 2) is kept as it is: this older path reads it as "seen" and never writes over it,
  // so a rollback of the game does not throw the isle's progress away (build.md 29).
  if (value?.v === 2) return { seen: true, checkpoint: null, newer: true };
  if (!value || typeof value !== 'object' || Array.isArray(value) || value.v !== 1 ||
    value.ftue !== undefined && value.ftue !== 'seen' ||
    Object.keys(value).some(key => !['v', 'ftue', 'checkpoint'].includes(key))) return empty();
  return { seen: value.ftue === 'seen', checkpoint: meadowCheckpoint(value.checkpoint) };
}

/** What storage holds; a broken or foreign value, or storage that cannot be read, is no save. */
export function readSave(storage) {
  try {
    const saved = decode(storage.getItem(SAVE_KEY));
    // The old game started in the meadow, so its visitors can skip the intro.
    saved.seen ||= storage.getItem('ruin-isle.visited') === 'yes';
    return saved;
  } catch { return empty(); }
}

/** Writes the whole save { seen, checkpoint }. False when storage refuses (blocked, full, missing). */
export function writeSave(storage, { seen = false, checkpoint = null } = {}) {
  try {
    storage.setItem(SAVE_KEY, JSON.stringify({ v: 1, ftue: seen ? 'seen' : undefined, checkpoint: meadowCheckpoint(checkpoint) ?? undefined }));
    storage.removeItem(OLD_COUNT_KEY);
    return true;
  } catch { return false; }
}

/**
 * The page's save after one save effect of the flow: what Continue restores. The page keeps its whole intent and
 * writes it whole; when storage refuses, the intent stays in memory (`pending`) and goes with the next write storage
 * takes, so a New Game's clear stays cleared and nothing older comes back from storage.
 */
export function commitSave(storage, memory, { seen, checkpoint } = {}) {
  // A newer save stands in storage: this path leaves it alone.
  if (memory.newer) return memory;
  // The first launch, once seen, stays seen.
  const intent = { seen: memory.seen || !!seen, checkpoint: checkpoint === undefined ? memory.checkpoint : checkpoint };
  intent.checkpoint = intent.checkpoint === null ? null : meadowCheckpoint(intent.checkpoint);
  return writeSave(storage, intent) ? intent : { ...intent, pending: true };
}

export function readResume(storage) {
  try {
    const level = storage.getItem(RESUME_KEY);
    // Keep the stored word readable by the earlier build on rollback.
    return level === 'temple' ? FIRST : level === 'meadow' || level === 'shore' || level === 'isle' ? level : null;
  } catch { return null; }
}

export function writeResume(storage, level) {
  try {
    if (isPrologue(level)) storage.setItem(RESUME_KEY, 'temple');
    else if (level === 'meadow' || level === 'shore' || level === 'isle') storage.setItem(RESUME_KEY, level);
    else storage.removeItem(RESUME_KEY);
    return true;
  } catch { return false; }
}

// ---- The isle's save, version 2 ---------------------------------------------------------------------------------
// Until the isle meets players (isle-meadow switches them), `?level=isle` without `?lab` keeps its own save under
// ISLE_KEY and never touches the player's SAVE_KEY. At the switch ISLE_KEY becomes SAVE_KEY.
// The parts are checked apart: the game as a whole (powers, fires, memories agree), else the save is empty; the book,
// the map and the lessons alone, else only that part is lost.

export const ISLE_KEY = 'ruin-isle.isle-trial';
/** The lessons the isle teaches once; a name not in this list makes the lessons part empty. */
export const ISLE_LESSONS = ['glide', 'spear', 'flame', 'hammer', 'dawn', 'counter', 'plunge', 'finish', 'help', 'hive'];

export const emptyIsle = () => ({ seen: false, game: null, book: newBook(), map: newMap(), lessons: [], flick: {}, owed: [] });

/** Reads a stored isle save; nothing that is wrong in it reaches the game. */
export function decodeIsle(raw) {
  const out = emptyIsle();
  if (typeof raw !== 'string' || raw.length > 256 * 1024) return out;
  let value;
  try { value = JSON.parse(raw); } catch { return out; }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return out;
  // The meadow of the old game: only "the prologue was seen" carries over; the isle begins on the shore.
  if (value.v === 1) return { ...out, seen: value.ftue === 'seen' };
  if (value.v !== 2) return out;
  out.seen = true;
  out.game = value.game == null ? null : readCheckpoint(value.game);
  out.book = readBook(value.book) ?? newBook();
  out.map = readMap(value.map) ?? newMap();
  const lessons = value.lessons;
  out.lessons = Array.isArray(lessons) && lessons.every(name => ISLE_LESSONS.includes(name)) ? [...new Set(lessons)] : [];
  const owed = value.owed;
  // Each owed line alone: one that is not a story line (an occasion's) is left out, the others stay.
  out.owed = Array.isArray(owed) ? owed.slice(0, 40).filter(id => typeof id === 'string' && Object.hasOwn(LINES, id)) : [];
  const flick = value.flick;
  if (flick && typeof flick === 'object' && !Array.isArray(flick) &&
    Object.values(flick).every(list => Array.isArray(list) && list.every(Number.isInteger))) out.flick = structuredClone(flick);
  return out;
}

export function readIsleSave(storage, key = ISLE_KEY) {
  try { return decodeIsle(storage.getItem(key)); } catch { return emptyIsle(); }
}

/** Writes the whole isle save; false when storage refuses. `game` null after a New Game. */
export function writeIsleSave(storage, { game, book, map, lessons, flick, owed = [] }, key = ISLE_KEY) {
  try {
    storage.setItem(key, JSON.stringify({ v: 2, ftue: 'seen', game: game ?? null, book, map, lessons, flick, owed }));
    return true;
  } catch { return false; }
}

/** New Game on the isle: the save is erased whole (asked once before, island-save spec). */
export function clearIsleSave(storage, key = ISLE_KEY) {
  return writeIsleSave(storage, { game: null, book: newBook(), map: newMap(), lessons: [], flick: {} }, key);
}
