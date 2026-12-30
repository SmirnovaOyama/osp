import type { LabInfo } from '../types.ts';

export const labs: LabInfo[] = [
    { id: 'interleave', name: '六条指令', about: '交错着走，亲手把数算错', lesson: 1, goals: ['让 counter 最后变成 4', '让 counter 最后变成 6', '把结果为 5 的两种走法都找出来'] },
    { id: 'ring-buffer', name: '转圈的格子', about: '两个指针，分不清空和满', lesson: 1, goals: ['只看指针：装到再也装不下', '加上 counter：满的时候 in 和 out 指着同一格', '让 in 和 out 都转完一圈'] },
    { id: 'rule-judge', name: '谁犯规了', about: '看图断案，四条准则', lesson: 1, goals: ['连着判对 5 张图', '四种犯规各抓到一次'] },
    { id: 'broken-locks', name: '撬锁', about: '五种进门办法，找出漏洞', lesson: 2, goals: ['把前三把锁各撬坏一次', 'Peterson：让刚出来的人想插队也插不成', '撬坏对调了两行的 Peterson'] },
    { id: 'interrupt-gap', name: '缝里的中断', about: '时钟偏在这时候响', lesson: 3, goals: ['不关中断：让两个进程一起进去', '关了中断：让时钟响在测试和上锁之间', '两个 CPU：关了中断也让它们一起进去'] },
    { id: 'swap-pass', name: '唯一的通行证', about: 'FALSE 在谁手里，谁就进去', lesson: 3, goals: ['让 P2 白转 5 圈', 'P2 一直在等，P1 和 P3 各进去 2 次', '把指令拆开执行，让两个进程一起进去'] },
    { id: 'sem-door', name: '钥匙和长椅', about: '一个数，管住一群人', lesson: 4, goals: ['记录型：让 value 变成 −2', '整型：让后来的人抢在先来的人前面', '盖上门只看 value，连对 5 次'] },
    { id: 'swait-dial', name: '下限和用量', about: '两个数，配出想要的规矩', lesson: 4, goals: ['每人要 3 个，不够 3 个就不给', '每人要 2 个，剩不到 5 个就停发', '只看不拿：有就放行，一个也不少'] },
    { id: 'precedence', name: '按图放行', about: '给箭头配上信号量', lesson: 4, goals: ['做饭图：怎么走都不乱', '少放一个，找出走乱的次序', '多箭头图：用最少的信号量管住它'] },
    { id: 'monitor-room', name: '一间屋子', about: '管程里只容得下一个人', lesson: 5, goals: ['让两位消费者都坐到 notempty 的椅子上', '叫醒一位等在 notfull 上的生产者', '等的人不让出屋子，把别人堵在门外'] },
    { id: 'pv-check', name: 'PV 验证机', about: '你写 P 和 V，它试遍走法', lesson: 6, goals: ['会合：次序对，也不死锁', '缓冲池：所有走法都通过', '缓冲池：写出一种会死锁的，走到卡住为止'] },
    { id: 'philosophers', name: '五根筷子', about: '五种拿法，谁卡住谁挨饿', lesson: 6, goals: ['先左后右：让五个人全卡住', '两根一起拿：0 号饿着，1 号和 4 号各吃完 3 顿', '拿不到就放回：五个人都放回过，一顿也没吃上'] },
    { id: 'readers-writers', name: '读写之争', about: '同一批人，换三条规矩', lesson: 6, goals: ['读者优先：让一位写者等满 15 拍', '写者优先：让一位读者等满 10 拍', '先来先进：刚才那批人，谁也没等过 6 拍'] },
    { id: 'spin-or-sleep', name: '转圈还是睡觉', about: '占锁多久，决定怎么等', lesson: 7, goals: ['找到两种等法一样贵的占锁时间', '连着 5 个场景选对等法'] },
];
