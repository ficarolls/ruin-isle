// How a foe answers each weapon (keeper-weapons, step 4), where the player picks the weapon. Plain data for the rules,
// the picture and the sound; nothing here moves a body.
//
// The small ones: the sword cuts (a flinch, sparks), the spear pierces (driven back along the thrust), the hammer
// crushes (thrown down, dust). The soldier's armour turns the sword and the spear (sparks, a clang, ARMOR of the
// damage) until a hammer blow breaks it: the armour bursts and he goes down; then every weapon bites in full.
//
// The guardian: only the interface for now, weapon -> place -> reaction, for the five places that answer a weapon
// (head, chest, forearm, shin, cape). His body may change (the whole-statue film), so the picture reads `reaction`
// from the hit event and may draw nothing yet.

/** What a blow of each weapon does to a small foe, as the hit event's `reaction`. */
export const SMALL = { sword: 'cut', spear: 'pierce', hammer: 'crush' };

/** The share of a sword's or spear's damage the soldier's armour lets through, until the hammer breaks it. */
export const ARMOR = .5;

/** The guardian's parts (src/colossus.js PARTS) as the five places that answer a weapon; the others answer none. */
export const PLACE_OF = {
  head: 'head', chest: 'chest', mantle_back: 'cape', mantle_lower_l: 'cape', mantle_lower_r: 'cape',
  forearm_l: 'forearm', forearm_r: 'forearm', shin_l: 'shin', shin_r: 'shin'
};
export const PLACES = ['head', 'chest', 'forearm', 'shin', 'cape'];

// scorch: the fire blackens the stone; chip: flakes fly; cut: the cloth of stone is slit; pierce: the point goes in and
// glows there; lodge: the point sticks in a crack; pin: the cape is pinned a moment; crack: a crack runs out from the
// blow; break: the stone gives (the shin's limp follows from the rules, not from here); none: it glances off.
const GUARDIAN = {
  sword: { head: 'scorch', chest: 'chip', forearm: 'chip', shin: 'chip', cape: 'cut' },
  spear: { head: 'pierce', chest: 'pierce', forearm: 'lodge', shin: 'lodge', cape: 'pin' },
  hammer: { head: 'crack', chest: 'crack', forearm: 'crack', shin: 'break', cape: 'none' }
};

/** The guardian's answer to `weapon` on his part `part`: { place, kind }, or null where the part is not one of the five. */
export function guardianReaction(weapon, part) {
  const place = PLACE_OF[part];
  const kind = place && GUARDIAN[weapon]?.[place];
  return kind ? { place, kind } : null;
}
