import type { Exercise } from '../types.ts';
import { told } from './ex1.ts';
import { reckoned } from './ex2.ts';
import { wrought } from './ex3.ts';

export const exercises: Exercise[] = [...told, ...reckoned, ...wrought];
