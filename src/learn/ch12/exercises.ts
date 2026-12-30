import type { Exercise } from '../types.ts';
import { ex1 } from './ex1.ts';
import { ex2 } from './ex2.ts';
import { ex3 } from './ex3.ts';
import { ex4 } from './ex4.ts';

export const exercises: Exercise[] = [...ex1, ...ex2, ...ex3, ...ex4];
