// The isle's pictures: the stage of the level `isle`, one picture record per part (make.js).
import { LEVELS } from '../../../levels/index.js';
import { makeIsleStage } from './make.js';
import { yardHearthView, yardView } from './yard/index.js';
import { hearthView } from './hearth/index.js';

// Eight blobs: the worst case of the yard's toys has eight foes awake in the fire (lab route `yard`).
export const isle = makeIsleStage(LEVELS.isle, [yardView, hearthView], { foes: { blob: 8 } });
export const yard = makeIsleStage(LEVELS.yard, [yardView, yardHearthView], { foes: { blob: 8 } });
