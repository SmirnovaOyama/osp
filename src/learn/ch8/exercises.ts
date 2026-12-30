import type { Exercise } from '../types.ts';
import { plain } from './ex1.ts';
import { worked } from './ex2.ts';
import { more } from './ex3.ts';

export const exercises: Exercise[] = [...plain, ...worked, ...more];
