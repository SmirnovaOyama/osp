import type { ChapterData } from '../types.ts';
import { exercises } from './exercises.ts';
import { labs } from './labs.ts';
import { lessons } from './lessons.ts';
import { rush } from './rush.ts';

const chapter: ChapterData = { lessons, labs, exercises, rush };
export default chapter;
