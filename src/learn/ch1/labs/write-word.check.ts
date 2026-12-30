import type { Must } from '../../../../scripts/learn.ts';
import { DISK, SECTORS, aim, create, free, load, look, save, seek, start, turn, write, writeBlock, writeFile, type State } from './write-word.sim.ts';

type Move = (s: State) => State;
const run = (s: State, ...moves: Move[]) => moves.reduce((x, m) => m(x), s);

export default function check(must: Must) {
    must(DISK.filter(b => b.owner).length === 9 && DISK.filter(free).length === 9, '一半的盘块应当空着');
    const whole = run(start('bare'), s => aim(s, 11), look, look, seek, turn, load, write, look, look);
    must(whole.won && whole.steps === 9 && whole.disk[11].now === 'word' && !whole.spoilt, `裸机上一步不错应当写成，走了 ${whole.steps} 步`);
    must(!run(start('bare'), s => aim(s, 11), seek, turn, load, write, look, look).won, '没查状态就发的命令应当丢掉');
    const still = run(start('bare'), s => aim(s, 11), look, look, load, write);
    must(still.spoilt && still.disk[0].now === 'word', '没有寻道，应当写在磁头停着的地方');
    const empty = run(start('bare'), s => aim(s, 11), look, look, seek, turn, write, look, look);
    must(!empty.won && empty.disk[11].now === 'zero', '没有送数据，应当写进一片零');
    must(!run(start('bare'), s => aim(s, 11), look, look, seek, turn, load, write, look).won, '没问到写完，不能算写成');
    DISK.forEach((b, i) => {
        const s = run(start('io'), x => aim(x, i), writeBlock);
        must(s.won === free(b) && s.spoilt === !!b.owner && s.steps === 2, `I/O 软件写 ${i} 号盘块的结果不对`);
        must(s.track * SECTORS + s.sector === i, `${i} 号盘块的磁道和扇区不对`);
    });
    must(!writeFile(start('file')).won, '没有建文件就写，应当不成');
    const file = run(start('file'), create, writeFile);
    must(file.won && file.steps === 2 && !file.spoilt && file.disk[3].now === 'word', '文件系统应当挑第一块空的');
    must(save(start('window')).won && save(start('window')).steps === 1, '窗口里应当一步写成');
}
