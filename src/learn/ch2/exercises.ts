import type { Exercise } from '../types.ts';
import { e1 } from './e1.ts';
import { e2 } from './e2.ts';
import { e3 } from './e3.ts';
import { e4 } from './e4.ts';

export const exercises: Exercise[] = [...e1, ...e2, ...e3, ...e4];
