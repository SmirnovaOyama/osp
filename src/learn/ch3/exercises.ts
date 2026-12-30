import type { Exercise } from '../types.ts';
import { ex1 } from './ex1.ts';
import { ex2 } from './ex2.ts';

export const exercises: Exercise[] = [...ex1, ...ex2];
