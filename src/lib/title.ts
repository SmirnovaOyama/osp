import { useEffect } from 'react';

export const SITE = 'Oyama Osp';

/** What the window or tab is called: the page's own name, then the site's. */
export function useTitle(title?: string) {
    useEffect(() => {
        document.title = title ? `${title} - ${SITE}` : SITE;
    }, [title]);
}
