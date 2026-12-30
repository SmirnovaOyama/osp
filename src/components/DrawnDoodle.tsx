import { useLayoutEffect, useRef } from 'react';
import { reducedMotion } from '../lib/spring';
import { writeDoodle } from '../motion/figures';
import Doodle, { type DoodleName } from './Doodle';

/** An empty page's drawing, drawn as the page opens. */
export function DrawnDoodle({ name, size = 4 }: { name: DoodleName; size?: number }) {
    const box = useRef<HTMLSpanElement>(null);
    useLayoutEffect(() => {
        const svg = box.current?.querySelector('svg');
        if (!svg || reducedMotion()) return;
        const pen = writeDoodle(svg);
        return () => pen.forEach(a => a.cancel());
    }, [name]);
    return (
        <span ref={box} className="inline-flex">
            <Doodle name={name} size={size} />
        </span>
    );
}
