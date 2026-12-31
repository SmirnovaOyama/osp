import { kept } from '../../lib/kept';

/* Code can be put together from pieces that say in words what they do, or
   typed. Pieces come first, since not everyone who reads this has ever written
   a program; whoever has chosen one of the two finds it in every lab. */

export type PadMode = 'pieces' | 'text';
export const padMode = kept<PadMode>('os-quiz.pad.v1', 'pieces', raw => (raw === 'text' ? 'text' : 'pieces'));
/** Whether a program that's only to be read is to be read in words. */
export const useInWords = () => padMode.use() === 'pieces';
