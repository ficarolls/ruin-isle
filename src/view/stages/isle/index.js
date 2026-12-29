// The isle's pictures: the stage of the level `isle`, one picture record per part (make.js).
import { withSummit } from '../summit/index.js';
import { LEVELS } from '../../../levels/index.js';
import { makeIsleStage } from './make.js';
import { HOURS } from './mood.js';
import { yardHearthView, yardView } from './yard/index.js';
import { hearthView } from './hearth/index.js';
import { meadowView } from './meadow/index.js';
import { summitView } from './far/index.js';
import { shoreView } from './shore/index.js';
import { caveView } from './cave/index.js';
import { forestView } from './forest/index.js';
import { terraceView } from './terrace/index.js';
import { huntView } from './hunt.js';

// Eight blobs: the worst case of the yard's toys has eight foes awake in the fire (lab route `yard`).
// Every place of the isle carries Tavi's lantern with Flick in it (view/flick.js).
export const isle = withSummit(makeIsleStage(LEVELS.isle, [meadowView, hearthView, forestView, caveView, shoreView, summitView, terraceView, huntView], { files: ['lantern', 'flick'], foes: { blob: 8 }, hours: HOURS }));
export const yard = makeIsleStage(LEVELS.yard, [yardView, yardHearthView], { files: ['lantern', 'flick'], foes: { blob: 8 } });
