// The meadow's pictures on the isle: the plain one always, the full one streamed in as the hero comes near.
import { meadowField } from './plain.js';
import { buildMeadow } from './full/index.js';

export const meadowView = {
  name: 'meadow',
  files: ['ruins'],
  // Its full picture: the old meadow's drawing on the new land, built in slices; its own group under the stage's.
  async load(kit, files, breathe) {
    const full = await buildMeadow(kit, files, breathe);
    full.group.visible = false;
    kit.group.add(full.group);
    return full;
  },
  show: (full, on) => full.show(on),
  drop: full => { full.group.removeFromParent(); full.dispose(); },
  reset: (full, run, fresh) => full.reset(run, fresh),
  event: (full, e, run, calm) => full.event(e, run, calm),
  update: (full, run, frame) => full.update(run, frame),
  shapes: () => [{ role: 'ground', geometry: meadowField() }],
  // The lab's look: over the meadow from the start, the court from its gate, the crag and the gorge.
  shots: [
    { at: [-15.4, 11, 94.2], to: [5, 12.2, -60], lens: 44 },
    { at: [-18, 22, 20], to: [30, 20, -30], lens: 46 },
    { at: [0, 14, -40], to: [0, 6, -110], lens: 50 }
  ]
};
