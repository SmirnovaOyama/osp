import { useState } from 'react';
import { play } from '../../lib/sound';

/* The keys under a field that's typed in: with them alone everything can be
   written on a phone, and its own keyboard stays away. */

/** What a key puts in, `│` being where the caret goes, and what's on it. */
export type PadKey = string | { text: string; show: string };

/** The two without which nothing can be put together by tapping alone. */
export const ENTER: PadKey = { text: '\n', show: '↵' };
export const RUB: PadKey = { text: '\b', show: '⌫' };

const SAYS: Record<string, string> = { '\n': '换行', '\b': '删除' };

/** The words of the lab, and behind `123` two rows of ten: the figures, `signs`, ⌫ and the way back. */
export function Keys({ keys, signs, press, locked }: { keys: readonly PadKey[]; signs: readonly PadKey[]; press: (text: string) => void; locked?: boolean }) {
    const [figures, setFigures] = useState(false);
    if (!keys.length) return null;
    return (
        // Pressing one mustn't take the caret out of the field, or a phone would put its keyboard away.
        <div className="pad-keys" role="group" aria-label="常用符号和名称" onMouseDown={e => e.preventDefault()}>
            {[keys, [...'1234567890', ...signs, RUB]].map((set, page) => (
                <div key={page} data-on={(page === 1) === figures || undefined}>
                    {set.map(k => {
                        const [text, show] = typeof k === 'string' ? [k, k.replace('│', '').trim()] : [k.text, k.show];
                        return (
                            <button
                                key={text}
                                type="button"
                                className="pad-key"
                                data-sign={text in SAYS ? '' : undefined}
                                disabled={locked}
                                aria-label={SAYS[text]}
                                onClick={() => {
                                    play('key');
                                    press(text);
                                }}
                            >
                                {show}
                            </button>
                        );
                    })}
                    <button type="button" className="pad-key" disabled={locked} aria-label={page ? '名称' : '数字和符号'} onClick={() => (play('key'), setFigures(!page))}>
                        {page ? 'abc' : '123'}
                    </button>
                </div>
            ))}
        </div>
    );
}
