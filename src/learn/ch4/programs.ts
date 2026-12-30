/* The pseudocode of the P and V answers, written once: an exercise shows it
   with its gaps, its answer shows it filled in, and check.ts runs it in every
   order its processes can take turns in. {{a|b}} is a gap that takes either. */

/** 生成正整数的 P1，取奇数的 P2，取偶数的 P3。 */
export const ODD_EVEN = {
    have: `semaphore empty = N, mutex = 1;
semaphore odd = 0, even = 0;`,
    p1: `process P1 {
  while (TRUE) {
    number = produce();
    {{P(empty)}};
    {{P(mutex)}};
    put();
    {{V(mutex)}};
    if (number % 2 == 0)
      {{V(even)}};
    else
      {{V(odd)}};
  }
}`,
    p2: `process P2 {
  while (TRUE) {
    {{P(odd)}};
    {{P(mutex)}};
    getodd();
    {{V(mutex)|V(empty)}};
    {{V(empty)|V(mutex)}};
    countodd();
  }
}`,
    p3: `process P3 {
  while (TRUE) {
    P(even);
    P(mutex);
    geteven();
    V(mutex);
    V(empty);
    counteven();
  }
}`,
};

/** 一个窗口、十个座位的银行。 */
export const BANK = {
    have: `semaphore empty = 10, mutex = 1;
semaphore full = 0, service = 0;`,
    customer: `process 顾客 i {
  {{P(empty)}};
  {{P(mutex)}};
  从取号机上获得一个号码;
  {{V(mutex)|V(full)}};
  {{V(full)|V(mutex)}};
  {{P(service)}};
  获得服务;
}`,
    clerk: `process 营业员 {
  while (TRUE) {
    {{P(full)}};
    {{V(empty)|V(service)}};
    {{V(service)|V(empty)}};
    为顾客服务;
  }
}`,
};

/** 计算进程和打印进程，中间一个单缓冲区。 */
export const SINGLE = {
    have: 'semaphore empty = 1, full = 0;',
    compute: `process 计算 {
  while (TRUE) {
    算出下一个结果;
    {{P(empty)}};
    把结果放入缓冲区;
    {{V(full)}};
  }
}`,
    print: `process 打印 {
  while (TRUE) {
    {{P(full)}};
    从缓冲区取出结果;
    {{V(empty)}};
    打印这个结果;
  }
}`,
};

/** 读、复制、打印，中间两个缓冲区。 */
export const COPY = {
    have: `semaphore empty1 = 1, full1 = 0;
semaphore empty2 = 1, full2 = 0;`,
    p1: `process P1 {
  while (TRUE) {
    {{P(empty1)}};
    读一个记录到缓冲区 1;
    {{V(full1)}};
  }
}`,
    p2: `process P2 {
  while (TRUE) {
    {{P(full1)|P(empty2)}};
    {{P(empty2)|P(full1)}};
    把缓冲区 1 复制到缓冲区 2;
    {{V(empty1)|V(full2)}};
    {{V(full2)|V(empty1)}};
  }
}`,
    p3: `process P3 {
  while (TRUE) {
    {{P(full2)}};
    打印缓冲区 2 的记录;
    {{V(empty2)}};
  }
}`,
};

/** 能放五个水果的盘子。 */
export const FRUIT = {
    have: `semaphore empty = 5, mutex = 1;
semaphore orange = 0, apple = 0;`,
    father: `process 爸爸 {
  while (TRUE) {
    挑一个水果;
    {{P(empty)}};
    {{P(mutex)}};
    把水果放进盘中;
    {{V(mutex)}};
    if (放的是橘子)
      {{V(orange)}};
    else
      {{V(apple)}};
  }
}`,
    son: `process 儿子 {
  while (TRUE) {
    {{P(orange)}};
    {{P(mutex)}};
    从盘中取一个橘子;
    {{V(mutex)|V(empty)}};
    {{V(empty)|V(mutex)}};
    享用橘子;
  }
}`,
    daughter: `process 女儿 {
  while (TRUE) {
    P(apple);
    P(mutex);
    从盘中取一个苹果;
    V(mutex);
    V(empty);
    享用苹果;
  }
}`,
};

const CHOPSTICKS = 'semaphore chopstick[5] = {1,1,1,1,1};';
/** 不会死锁的五位哲学家，三种办法。 */
export const DINERS = {
    seats: {
        have: `${CHOPSTICKS}
semaphore seat = 4;`,
        one: `process 哲学家 i {
  while (TRUE) {
    思考;
    {{P(seat)}};
    {{P(chopstick[i])|P(chopstick[(i+1)%5])}};
    {{P(chopstick[(i+1)%5])|P(chopstick[i])}};
    进餐;
    V(chopstick[i]);
    V(chopstick[(i+1)%5]);
    {{V(seat)}};
  }
}`,
    },
    sides: {
        have: CHOPSTICKS,
        one: `process 哲学家 i {
  while (TRUE) {
    思考;
    if (i % 2 == 1) {
      {{P(chopstick[i])}};
      {{P(chopstick[(i+1)%5])}};
    } else {
      {{P(chopstick[(i+1)%5])}};
      {{P(chopstick[i])}};
    }
    进餐;
    V(chopstick[i]);
    V(chopstick[(i+1)%5]);
  }
}`,
    },
    turn: {
        have: `${CHOPSTICKS}
semaphore mutex = 1;`,
        one: `process 哲学家 i {
  while (TRUE) {
    思考;
    P(mutex);
    P(chopstick[i]);
    P(chopstick[(i+1)%5]);
    V(mutex);
    进餐;
    V(chopstick[i]);
    V(chopstick[(i+1)%5]);
  }
}`,
    },
};

/** Peterson 算法，前两句可以照原样，也可以颠倒。 */
export const peterson = (i: 0 | 1, swapped = false) => {
    const j = 1 - i;
    const first = [`flag[${i}] = TRUE;`, `turn = ${j};`];
    return `${(swapped ? first.reverse() : first).join('\n')}
while (flag[${j}] && turn == ${j}) ;
临界区;
flag[${i}] = FALSE;`;
};
export const PETERSON = `do {\n  {{flag[i] = TRUE}};\n  $\\{\\{\\text{turn} = j\\}\\}$;\n  while ({{flag[j] && turn == j}}) ;\n  临界区;\n  {{flag[i] = FALSE}};\n  剩余区;\n} while (TRUE);`;

/** 比它早的三种写法。 */
export const EARLIER = {
    turns: `while (turn != i) ;
临界区;
turn = j;`,
    look: `while (flag[j]) ;
flag[i] = TRUE;
临界区;
flag[i] = FALSE;`,
    raise: `flag[i] = TRUE;
while (flag[j]) ;
临界区;
flag[i] = FALSE;`,
};

/** 硬件指令上锁。 */
export const HARDWARE = {
    ts: `while ({{TS(&lock)}}) ;
临界区;
lock = {{FALSE}};`,
    swap: `key = {{TRUE}};
do {
  {{swap(&lock, &key)}};
} while (key != {{FALSE}});
临界区;
lock = {{FALSE}};`,
};

/** 用关中断做的整型信号量。 */
export const MASKED = {
    stuck: `wait(S) {
  关中断;
  while (S <= 0) ;
  S = S - 1;
  开中断;
}`,
    wait: `wait(S) {
  {{关中断}};
  while (S <= 0) {
    {{开中断}};
    {{关中断}};
  }
  S = S - 1;
  {{开中断}};
}`,
    signal: `signal(S) {
  {{关中断}};
  S = S + 1;
  {{开中断}};
}`,
};

/** 做一碗面的五步。 */
export const NOODLES = {
    have: 'semaphore a = 0, b = 0, c = 0, d = 0;',
    all: `process 烧水 { 烧水; {{V(a)}}; }
process 切菜 { 切菜; {{V(b)}}; }
process 煮面 { {{P(a)}}; 煮面; {{V(c)}}; }
process 炒 { {{P(b)}}; 炒浇头; {{V(d)}}; }
process 装 { {{P(c)|P(d)}}; {{P(d)|P(c)}}; 装碗; }`,
};

/** 两个进程各走一遍，最后的 x 和 y。 */
export const LAST = {
    have: `int x = 1, y = 2;
semaphore s = 0;`,
    a: `x = x + y;
V(s);
y = x + 1;`,
    b: `P(s);
x = x * 2;
y = y + x;`,
};

/** 缓冲池有三格的生产者和消费者，标准写法拆成零件，好一处一处地改。 */
export const POOL = {
    have: 'semaphore mutex = 1, empty = 3, full = 0;',
    producer: (before = 'P(empty);\n    P(mutex);', after = 'V(mutex);\n    V(full);') => `process 生产者 {
  while (TRUE) {
    生产一个产品;
    ${before}
    放入缓冲池;
    ${after}
  }
}`,
    consumer: (before = 'P(full);\n    P(mutex);', after = 'V(mutex);\n    V(empty);') => `process 消费者 {
  while (TRUE) {
    ${before}
    从缓冲池取出;
    ${after}
    消费这个产品;
  }
}`,
};

/** 车架和车轮共用的货架。 */
export const SHELF = {
    have: `semaphore empty = N, mutex = 1;
semaphore frame = 0, wheel = 0;
semaphore fmax = N - 2, wmax = N - 1;`,
    a: `process 甲 {
  while (TRUE) {
    做一个车架;
    {{P(fmax)}};
    {{P(empty)}};
    {{P(mutex)}};
    把车架放上货架;
    V(mutex);
    {{V(frame)}};
  }
}`,
    b: `process 乙 {
  while (TRUE) {
    做一个车轮;
    P(wmax);
    P(empty);
    P(mutex);
    把车轮放上货架;
    V(mutex);
    V(wheel);
  }
}`,
    c: `process 丙 {
  while (TRUE) {
    {{P(frame)}};
    P(wheel); P(wheel);
    P(mutex);
    取 1 个车架和 2 个车轮;
    V(mutex);
    V(empty); V(empty); V(empty);
    {{V(fmax)|V(wmax)}};
    {{V(wmax)|V(fmax)}};
    {{V(wmax)|V(fmax)}};
    装成一辆车;
  }
}`,
};

/** 读者和写者：谁先来谁先进。 */
export const FAIR = {
    have: `semaphore rmutex = 1, wmutex = 1;
semaphore s = 1;
int readcount = 0;`,
    reader: `process 读者 {
  while (TRUE) {
    {{P(s)}};
    P(rmutex);
    if (readcount == 0) {{P(wmutex)}};
    readcount++;
    V(rmutex);
    {{V(s)}};
    读;
    P(rmutex);
    readcount--;
    if (readcount == 0) {{V(wmutex)}};
    V(rmutex);
  }
}`,
    writer: `process 写者 {
  while (TRUE) {
    {{P(s)}};
    {{P(wmutex)}};
    写;
    {{V(wmutex)|V(s)}};
    {{V(s)|V(wmutex)}};
  }
}`,
};

/** 一座独木桥，两个方向的人。 */
export const BRIDGE = {
    have: `semaphore bridge = 1;
semaphore nmutex = 1, smutex = 1;
int north = 0, south = 0;`,
    north: `process 向北的人 {
  {{P(nmutex)}};
  if (north == 0) {{P(bridge)}};
  north++;
  {{V(nmutex)}};
  向北过桥;
  {{P(nmutex)}};
  north--;
  if (north == 0) {{V(bridge)}};
  {{V(nmutex)}};
}`,
    south: `process 向南的人 {
  P(smutex);
  if (south == 0) P(bridge);
  south++;
  V(smutex);
  向南过桥;
  P(smutex);
  south--;
  if (south == 0) V(bridge);
  V(smutex);
}`,
};
