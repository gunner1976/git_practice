/** The microscopic scenes: one file each in micro/. See micro/kit.ts. */
export * from './micro/kit.ts';
import type { MicroScene } from './micro/kit.ts';
import { scene as cardiac } from './micro/cardiac.ts';
import { scene as nephron } from './micro/nephron.ts';

export const MICRO: MicroScene[] = [cardiac, nephron];
