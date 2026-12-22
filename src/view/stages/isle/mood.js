// The playground's day: the meadow's clear morning light, so grey shapes read by their light and shadow alone.
import { mood as meadow } from '../meadow/mood.js';

export const mood = {
  ...meadow,
  // A higher sun from the south-west: long but not black shadows over the decks, the tower's side lit as one flies by.
  sun: [-.55, .62, .56],
  airDensity: [.0034, 1.25, .92, 1]
};
