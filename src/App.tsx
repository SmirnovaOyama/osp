import { memo, useLayoutEffect, useRef } from 'react';
import BottomNav from './components/BottomNav';
import Doodle, { NAV_DOODLES } from './components/Doodle';
import PixelTree from './components/PixelTree';
import Sidebar from './components/Sidebar';
import { PixelCatProvider } from './contexts/PixelCatContext';
import { chapterOf, question } from './data';
import { cameBack, entryKey, go, useRoute, type Route } from './lib/router';
import { Home } from './pages/Home';
import { CodePage, ImportPage } from './pages/Carry';
import { ChapterPage, ResultPage, SavedPage, TopicPage } from './pages/Lists';
import { CardsPage } from './pages/learn/Cards';
import { LearnChapter } from './pages/learn/Chapter';
import { ExercisePage } from './pages/learn/Exercise';
import { LabPage } from './pages/learn/Lab';
import { LearnHome } from './pages/learn/Learn';
import { LessonPage } from './pages/learn/Lesson';
import { RushPage } from './pages/learn/Rush';
import { QuestionPage } from './pages/Question';
import { SearchPage } from './pages/SearchPage';
import { Settings } from './pages/Settings';
import { Start, useStranger } from './pages/Start';

/* Journal's app shell: the sidebar on a wide window, the page area that
   scrolls on its own, and the floating island of tabs on a phone. */

type Tab = 'journal' | 'learn' | 'search' | 'saved' | 'settings';

const TABS: { id: Tab; label: string; to: Route }[] = [
    { id: 'journal', label: '习题', to: { page: 'home' } },
    { id: 'learn', label: '学习', to: { page: 'learn' } },
    { id: 'search', label: '搜索', to: { page: 'search' } },
    { id: 'saved', label: '收藏', to: { page: 'saved' } },
    { id: 'settings', label: '设置', to: { page: 'settings' } },
];

function tabOf(r: Route): Tab {
    switch (r.page) {
        case 'learn':
        case 'learn-chapter':
        case 'lesson':
        case 'exercise':
        case 'lab':
        case 'cards':
        case 'rush':
            return 'learn';
        case 'search':
        case 'topic':
            return 'search';
        case 'saved':
        case 'settings':
            return r.page;
        case 'import':
            return 'settings';
        default:
            return 'journal';
    }
}

/** A tab's doodle, sized for the bottom bar's 30px mark. */
const NAV = TABS.map(({ id, label }) => {
    const Icon = () => <Doodle name={NAV_DOODLES[id]} size={1.875} className="-my-1" />;
    return { id, label, icon: Icon };
});

/** What a page is, for its scroll and its remount: the next question and
 *  another tab under the same title are the same page still. */
function keyOf(r: Route): string {
    switch (r.page) {
        case 'question':
            return `q:${r.within}:${r.within === 'chapter' && question(r.n) ? chapterOf(r.n).id : ''}`;
        case 'chapter':
            return `c:${r.id}`;
        case 'topic':
            return `t:${r.topic}`;
        case 'result':
            return `e:${r.at}`;
        case 'learn-chapter':
        case 'exercise':
        case 'cards':
        case 'rush':
            return `${r.page}:${r.id}`;
        case 'lesson':
            return `lesson:${r.id}.${r.lesson}`;
        case 'lab':
            return `lab:${r.id}.${r.lab}`;
        case 'settings':
            return `settings:${r.sub && !['general', 'data', 'about'].includes(r.sub) ? r.sub : window.innerWidth < 768 ? (r.sub ?? '') : ''}`;
        default:
            return r.page;
    }
}

function Page({ route: r }: { route: Route }) {
    switch (r.page) {
        case 'chapter':
            return <ChapterPage id={r.id} />;
        case 'question':
            return <QuestionPage n={r.n} within={r.within} />;
        case 'result':
            return <ResultPage at={r.at} />;
        case 'learn':
            return <LearnHome tab={r.tab} />;
        case 'learn-chapter':
            return <LearnChapter id={r.id} />;
        case 'lesson':
            return <LessonPage id={r.id} n={r.lesson} part={r.part} />;
        case 'exercise':
            return <ExercisePage id={r.id} n={r.n} />;
        case 'lab':
            return <LabPage id={r.id} lab={r.lab} />;
        case 'cards':
            return <CardsPage id={r.id} />;
        case 'rush':
            return <RushPage id={r.id} />;
        case 'search':
            return <SearchPage />;
        case 'topic':
            return <TopicPage topic={r.topic} />;
        case 'saved':
            return <SavedPage />;
        case 'import':
            return <ImportPage code={r.code} />;
        case 'settings':
            return r.sub === 'code' ? <CodePage /> : <Settings sub={r.sub} />;
        case 'start':
            // Outside the shell, with no menu beside it (Door).
            return null;
        default:
            return <Home tab={r.tab} />;
    }
}

const Shell = memo(function Shell() {
    const route = useRoute();
    const scroller = useRef<HTMLDivElement>(null);
    const scrolled = useRef(new Map<string, number>());
    const key = keyOf(route);
    // A page come back to is put back where it was scrolled.
    useLayoutEffect(() => {
        const el = scroller.current;
        if (!el) return;
        const at = entryKey();
        el.scrollTo(0, cameBack() ? (scrolled.current.get(at) ?? 0) : 0);
        const save = () => scrolled.current.set(at, el.scrollTop);
        el.addEventListener('scroll', save, { passive: true });
        return () => el.removeEventListener('scroll', save);
    }, [key]);

    const tab = tabOf(route);
    /** Pages that fill the window themselves, with a bar at their foot. */
    const whole = route.page === 'question' || route.page === 'exercise';
    const select = (id: string) => go(TABS.find(t => t.id === id)!.to, { move: 'none' });
    return (
        <div className="h-[100dvh] w-full bg-[var(--bg)] flex flex-col md:flex-row font-sans text-[var(--text)] overflow-hidden">
            <Sidebar navItems={NAV} currentView={tab} onViewChange={select} />
            <div className="flex-1 flex flex-col overflow-hidden w-full bg-[var(--bg)] relative">
                <div aria-hidden="true" className="md:hidden shrink-0 h-[env(safe-area-inset-top,0px)]" />
                {/* Not behind a question or a lesson: their foot is where the options and the explanation are. */}
                {!whole && !['lesson', 'lab', 'cards', 'rush'].includes(route.page) && <PixelTree />}
                <div ref={scroller} key={key} className={`main-view flex-1 flex flex-col overflow-x-hidden overflow-y-auto scrollbar-hide ${whole ? '' : 'scroll-pb-nav'}`}>
                    <div className="flex-1">
                        <Page route={route} />
                    </div>
                </div>
                <BottomNav tabs={NAV} activeTab={tab} onSelect={select} pageKey={key} />
            </div>
        </div>
    );
});

/** Someone new is met at the door; sent straight to a page, they're let in. */
function Door() {
    const route = useRoute();
    const stranger = useStranger();
    if (route.page === 'start') return <Start again />;
    return stranger && route.page === 'home' && !route.tab ? <Start again={false} /> : <Shell />;
}

export default function App() {
    return (
        <PixelCatProvider>
            <Door />
        </PixelCatProvider>
    );
}
