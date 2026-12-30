import type { Chapter, Question } from './types';
import { ch1 } from './ch1.ts';
import { ch2 } from './ch2.ts';
import { ch3 } from './ch3.ts';
import { ch4 } from './ch4.ts';
import { ch5 } from './ch5.ts';
import { ch6 } from './ch6.ts';
import { ch7 } from './ch7.ts';
import { ch8 } from './ch8.ts';
import { ch9 } from './ch9.ts';

export const CHAPTERS: Chapter[] = [
    { id: 1, name: '操作系统引论', about: '用户态与内核态、中断、系统调用', questions: ch1 },
    { id: 2, name: '进程的描述与控制', about: '进程状态、线程、管道', questions: ch2 },
    { id: 3, name: '处理机调度与死锁', about: '调度算法、银行家算法', questions: ch3 },
    { id: 4, name: '进程同步', about: '互斥、信号量、管程', questions: ch4 },
    { id: 5, name: '存储器管理', about: '分区、分页、分段', questions: ch5 },
    { id: 6, name: '虚拟存储器', about: '缺页、置换算法、工作集', questions: ch6 },
    { id: 7, name: '输入输出系统', about: '中断与 DMA、驱动、缓冲', questions: ch7 },
    { id: 8, name: '文件管理', about: '索引结点、链接、空闲空间', questions: ch8 },
    { id: 9, name: '磁盘存储器管理', about: '磁盘调度、访问时间、RAID', questions: ch9 },
];

export const QUESTIONS: Question[] = CHAPTERS.flatMap((c) => c.questions);

const byNumber = new Map(QUESTIONS.map((q) => [q.n, q]));
const home = new Map(CHAPTERS.flatMap((c) => c.questions.map((q) => [q.n, c] as const)));

export const question = (n: number): Question | undefined => byNumber.get(n);
export const chapterOf = (n: number): Chapter => home.get(n)!;
export const chapter = (id: number): Chapter | undefined => CHAPTERS.find((c) => c.id === id);
