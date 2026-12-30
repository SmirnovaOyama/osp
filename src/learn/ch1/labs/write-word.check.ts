import type { Must } from '../../../../scripts/learn.ts';
import { DISK, SECTORS, aim, create, free, load, look, save, seek, start, turn, write, writeBlock, writeFile, type State } from './write-word.sim.ts';

type Move = (s: State) => State;
const run = (s: State, ...moves: Move[]) => moves.reduce((x, m) => m(x), s);

export default function check(must: Must) {
    must(DISK.filter(b => b.owner).length === 9 && DISK.filter(free).length === 9, '应当有一半的盘块处于空闲状态');
    const whole = run(start('bare'), s => aim(s, 11), look, look, seek, turn, load, write, look, look);
    must(whole.won && whole.steps === 9 && whole.disk[11].now === 'word' && !whole.spoilt, `用户在裸机上没有任何失误时，写入应当成功，实际用了 ${whole.steps} 步`);
    must(!run(start('bare'), s => aim(s, 11), seek, turn, load, write, look, look).won, '磁盘忙碌时，它不应当执行收到的命令');
    const still = run(start('bare'), s => aim(s, 11), look, look, load, write);
    must(still.spoilt && still.disk[0].now === 'word', '用户没有寻道时，数据应当写在磁头当前所在的位置');
    const empty = run(start('bare'), s => aim(s, 11), look, look, seek, turn, write, look, look);
    must(!empty.won && empty.disk[11].now === 'zero', '用户没有传送数据时，扇区应当全部写为 0');
    must(!run(start('bare'), s => aim(s, 11), look, look, seek, turn, load, write, look).won, '用户尚未查询到写操作完成时，写入不应当算作成功');
    DISK.forEach((b, i) => {
        const s = run(start('io'), x => aim(x, i), writeBlock);
        must(s.won === free(b) && s.spoilt === !!b.owner && s.steps === 2, `I/O 软件写 ${i} 号盘块的结果不对`);
        must(s.track * SECTORS + s.sector === i, `${i} 号盘块的磁道和扇区不对`);
    });
    must(!writeFile(start('file')).won, '文件尚未创建时，写入应当失败');
    const file = run(start('file'), create, writeFile);
    must(file.won && file.steps === 2 && !file.spoilt && file.disk[3].now === 'word', '文件系统应当选取第一个空闲的盘块');
    must(save(start('window')).won && save(start('window')).steps === 1, '用户在窗口中应当只用一步完成写入');
}
