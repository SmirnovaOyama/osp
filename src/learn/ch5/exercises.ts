import type { Exercise } from '../types.ts';
import { said } from './exercises-1.ts';
import { worked } from './exercises-2.ts';
import { more } from './exercises-3.ts';

export const exercises: Exercise[] = [...said, ...worked, ...more];
