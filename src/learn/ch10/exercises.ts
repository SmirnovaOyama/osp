import type { Exercise } from '../types.ts';
import { more } from './ex-more.ts';
import { schedule } from './ex-schedule.ts';
import { structure } from './ex-structure.ts';
import { sync } from './ex-sync.ts';
import { system } from './ex-system.ts';

export const exercises: Exercise[] = [...structure, ...system, ...sync, ...schedule, ...more];
