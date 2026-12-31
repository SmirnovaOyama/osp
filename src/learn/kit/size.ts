import { useEffect, useState } from 'react';

/* The type grows on a wide screen (index.css), and whatever is laid out in px
   around words has to grow with it. Where CSS puts it in its place, `rem` will
   do; where that is reckoned here, `useUnit` says how large one px has become. */

export const rem = (px: number) => `${px / 16}rem`;

export const unit = () => parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1;

export function useUnit() {
    const [u, setU] = useState(unit);
    useEffect(() => {
        const look = () => setU(unit());
        window.addEventListener('resize', look);
        return () => window.removeEventListener('resize', look);
    }, []);
    return u;
}
