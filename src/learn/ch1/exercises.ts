import type { Exercise } from '../types.ts';
import { origins } from './ex1.ts';
import { workings } from './ex2.ts';
import { timing } from './ex3.ts';
import { more } from './ex4.ts';

export const exercises: Exercise[] = [...origins, ...workings, ...timing, ...more];
