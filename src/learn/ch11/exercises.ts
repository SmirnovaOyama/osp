import type { Exercise } from '../types.ts';
import { concepts } from './ex1.ts';
import { cloud } from './ex2.ts';
import { more } from './ex3.ts';

export const exercises: Exercise[] = [...concepts, ...cloud, ...more];
