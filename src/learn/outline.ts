/* The twelve chapters and their lessons, for the pages that list them. What's
   in a lesson is loaded with its chapter (./index.ts). */

export interface ChapterOutline {
    id: number;
    name: string;
    /** What's in it, for its card. */
    about: string;
    lessons: string[];
}

export const OUTLINE: ChapterOutline[] = [
    {
        id: 1,
        name: '操作系统引论',
        about: '发展过程、并发与共享、双重模式、系统调用',
        lessons: ['操作系统的目标和作用', '操作系统的发展过程', '操作系统的基本特性', '操作系统的运行环境', '操作系统的主要功能', '操作系统的结构', '系统调用'],
    },
    {
        id: 2,
        name: '进程的描述与控制',
        about: '前趋图、状态转换、进程控制、通信、线程',
        lessons: ['前趋图和程序执行', '进程的描述', '进程控制', '进程通信', '线程的概念', '线程的实现'],
    },
    {
        id: 3,
        name: '处理机调度与死锁',
        about: '调度算法、实时调度、银行家算法、死锁检测',
        lessons: ['处理机调度概述', '调度算法', '实时调度', 'Linux 进程调度', '死锁概述', '死锁预防', '死锁避免', '死锁的检测与解除'],
    },
    {
        id: 4,
        name: '进程同步',
        about: '临界区、信号量、管程、经典同步问题',
        lessons: ['进程同步的概念', '软件同步机制', '硬件同步机制', '信号量机制', '管程机制', '经典的进程同步问题', 'Linux 进程同步机制'],
    },
    {
        id: 5,
        name: '存储器管理',
        about: '装入与链接、分区、分页、分段、段页式',
        lessons: ['存储器的层次结构', '程序的装入与链接', '对换与覆盖', '连续分配存储管理方式', '分页存储管理方式', '分段存储管理方式', '段页式存储管理方式', '分页和分段的实例'],
    },
    {
        id: 6,
        name: '虚拟存储器',
        about: '局部性、请求分页、置换算法、工作集',
        lessons: ['虚拟存储器概述', '请求分页存储管理方式', '页面置换算法', '抖动与工作集', '请求分段存储管理方式', '虚拟存储器的实例'],
    },
    {
        id: 7,
        name: '输入输出系统',
        about: '控制方式、中断、驱动、缓冲、磁盘调度',
        lessons: ['I/O 系统的功能、模型和接口', 'I/O 设备和设备控制器', '中断和中断处理程序', '设备驱动程序', '与设备无关的 I/O 软件', '用户层的 I/O 软件', '缓冲区管理', '磁盘性能和磁盘调度'],
    },
    {
        id: 8,
        name: '文件管理',
        about: '逻辑结构、目录、共享、保护',
        lessons: ['文件和文件系统', '文件的逻辑结构', '文件目录', '文件共享', '文件保护', '虚拟文件系统与 ext2'],
    },
    {
        id: 9,
        name: '磁盘存储器管理',
        about: '外存组织、空闲空间、RAID、数据一致性',
        lessons: ['外存的组织方式', '文件存储空间的管理', '提高磁盘 I/O 速度的途径', '提高磁盘可靠性的技术', '存储新技术', '数据一致性控制'],
    },
    {
        id: 10,
        name: '多处理机操作系统',
        about: 'UMA 与 NUMA、自旋锁、线程调度',
        lessons: ['多处理机系统的基本概念', '多处理机系统的结构', '多处理机操作系统的特征与分类', '进程同步', '多处理机系统的进程调度'],
    },
    {
        id: 11,
        name: '虚拟化和云计算',
        about: '虚拟机监视器、影子页表、云服务',
        lessons: ['虚拟化的基本概念', '虚拟化技术', '云计算', '虚拟化和云计算的实例'],
    },
    {
        id: 12,
        name: '保护和安全',
        about: '加密、验证、攻击、可信系统',
        lessons: ['安全环境', '数据加密技术', '用户验证', '来自系统内部的攻击', '来自系统外部的攻击', '可信系统'],
    },
];

export const outline = (id: number) => OUTLINE.find(c => c.id === id);

/** Ten hues for the chapters, as for any names; the eleventh begins again. */
export const hue = (id: number) => ((id - 1) % 10) + 1;
export const colorOf = (id: number) => `var(--curve-${hue(id)})`;
export const inkOf = (id: number) => `var(--curve-${hue(id)}-ink)`;
