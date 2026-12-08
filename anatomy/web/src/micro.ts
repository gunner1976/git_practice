/** The microscopic scenes: one file each in micro/. See micro/kit.ts. */
export * from './micro/kit.ts';
import type { MicroScene } from './micro/kit.ts';
import { scene as cardiac } from './micro/cardiac.ts';
import { scene as nephron } from './micro/nephron.ts';
import { scene as neuron } from './micro/neuron.ts';
import { scene as synapse } from './micro/synapse.ts';
import { scene as muscle } from './micro/muscle.ts';
import { scene as sarcomere } from './micro/sarcomere.ts';
import { scene as alveolus } from './micro/alveolus.ts';
import { scene as cell } from './micro/cell.ts';

export const MICRO: MicroScene[] = [cell, neuron, synapse, muscle, sarcomere, cardiac, alveolus, nephron];
