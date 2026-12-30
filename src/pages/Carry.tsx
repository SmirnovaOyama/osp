import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import PageHeader, { PAGE_COLUMN } from '../components/PageHeader';
import { Roll } from '../components/RollText';
import { settingsSection } from '../components/SettingsListItem';
import { FactRow, muted, rowBase, rowLabel, rowValue } from '../components/SettingsRows';
import { camera, getRecords, linkHere, setRecords, startOver, takeCode, takeFile, takePicture, useIncoming, useRecords } from '../lib/carry';
import { toCodes } from '../lib/pack';
import { REACHES, readQr } from '../lib/qr';
import { KINDS, merge, nothing, same, type Parcel, type Records } from '../lib/records';
import { backOr, go } from '../lib/router';
import { reducedMotion } from '../lib/spring';
import { useTitle } from '../lib/title';
import { dayText } from '../lib/words';

/* The records on their way out as a QR code, and on their way in. */

const up = { page: 'settings', sub: 'data' } as const;

/* ── out ── */

/** How long each of several codes is up, in ms: long enough for a camera to have a few looks at it. */
const TURN = 250;

export function CodePage() {
    const records = useRecords();
    const [codes, setCodes] = useState<string[]>([]);
    const [turn, setTurn] = useState(0);
    useTitle('二维码');
    useEffect(() => {
        let on = true;
        void toCodes(records, Date.now()).then(c => on && setCodes(c));
        return () => {
            on = false;
        };
    }, [records]);
    useEffect(() => {
        if (codes.length < 2) return;
        const t = window.setInterval(() => setTurn(n => n + 1), TURN);
        return () => window.clearInterval(t);
    }, [codes]);
    const i = codes.length ? turn % codes.length : 0;
    return (
        <>
            <PageHeader title="二维码" onBack={() => backOr(up)} />
            <div className={`${PAGE_COLUMN} pt-2 pb-8`}>
                {nothing(records) ? (
                    <p className={`text-sm ${muted}`}>这台设备上没有任何记录。</p>
                ) : (
                    <>
                        <div className="carry-square code-card">
                            {codes[i] && <QRCodeSVG value={[linkHere(), codes[i]]} level="L" marginSize={4} bgColor="#ffffff" fgColor="#1a1714" title={codes.length > 1 ? `二维码，共 ${codes.length} 张` : '二维码'} />}
                        </div>
                        {codes.length > 1 && <div className="code-turn" style={{ '--of': codes.length, '--i': i } as CSSProperties} />}
                        <div className={`${settingsSection} mt-6`}>
                            {KINDS.filter(k => k.of(records)).map(k => (
                                <FactRow key={k.name} label={k.name} value={`${k.of(records)} ${k.unit}`} />
                            ))}
                        </div>
                    </>
                )}
            </div>
        </>
    );
}

/* ── in ── */

export function ImportPage({ code }: { code?: string }) {
    const { of, got, parcel, broken } = useIncoming();
    const [, look] = useState(0);
    // Opened by a phone's camera, with one of the codes in the address: taken out of it, so it isn't there to be sent on.
    const [opening, setOpening] = useState(!!code);
    const [wrong, setWrong] = useState(false);
    const scanned = useRef(false);
    useTitle('导入学习进程');
    useEffect(() => {
        if (!code) return;
        const left = takeCode(code);
        setWrong(left === null);
        // Not something from another time instead.
        if (left === null) startOver();
        if (left !== 0) setOpening(false);
        go({ page: 'import' }, { replace: true });
    }, [code]);
    // Read by the camera here, the frame gets to close before the page moves on.
    const [shown, setShown] = useState<Parcel | null>(() => (code ? null : parcel));
    useEffect(() => {
        if (broken) setOpening(false);
        if (!parcel) return setShown(null);
        const t = window.setTimeout(() => (setShown(parcel), setOpening(false)), scanned.current && !reducedMotion() ? 700 : 0);
        return () => window.clearTimeout(t);
    }, [parcel, broken]);
    return (
        <>
            <PageHeader title="导入学习进程" subtitle={shown?.at ? sentAt(shown.at) : undefined} onBack={() => backOr(up)} />
            <div className={`${PAGE_COLUMN} pt-2 pb-8`}>
                {shown ? (
                    <Arrived key={shown.at} parcel={shown} />
                ) : (
                    !opening && (
                        <Scan
                            of={of}
                            got={got}
                            problem={broken ? '相机没有读出完整的内容，请重新扫描。' : wrong ? '这个二维码缺少部分内容。' : undefined}
                            onText={text => {
                                scanned.current = true;
                                setWrong(false);
                                return takeCode(text) !== null;
                            }}
                            onFile={async file => {
                                const good = await takeFile(file);
                                if (good) look(n => n + 1);
                                return good;
                            }}
                        />
                    )
                )}
            </div>
        </>
    );
}

const sentAt = (at: number) => {
    const day = dayText(at);
    return `${day}${/\d$/.test(day) ? ' ' : ''}导出`;
};

/** What came in, beside what's here: how much of it is new, then a button that puts it in. */
function Arrived({ parcel }: { parcel: Parcel }) {
    const mine = useRecords();
    /** What was here before it was put in; none while it hasn't been. */
    const [before, setBefore] = useState<Records | null>(null);
    const was = before ?? mine;
    const next = useMemo(() => merge(was, parcel.records), [was, parcel]);
    const rows = useMemo(() => KINDS.map(k => ({ ...k, all: k.of(next), more: k.of(next) - k.of(was) })).filter(k => k.more > 0), [next, was]);
    const finish = () => {
        go({ page: 'home' }, { replace: true });
        startOver();
    };
    if (same(next, was))
        return (
            <div className="m-appear">
                <p className="text-sm">这台设备已经保存了这些记录。</p>
                <div className="carry-keys">
                    <button type="button" className="btn-primary" onClick={finish}>
                        完成
                    </button>
                </div>
            </div>
        );
    return (
        <div className="m-appear">
            <div className={settingsSection}>
                {rows.map(k => (
                    <div key={k.name} className={rowBase}>
                        <span className={`shrink-0 ${rowLabel}`}>{k.name}</span>
                        <Roll className={`${rowValue} tabular-nums`} text={before ? `${k.all} ${k.unit}` : `+${k.more} ${k.unit}`} />
                    </div>
                ))}
                {/* Further on in what's been begun already: nothing to count, but something all the same. */}
                {!rows.length && <FactRow label="学习进度" value={before ? '已更新' : '有更新'} />}
            </div>
            <div className="carry-keys">
                {before ? (
                    <>
                        <button
                            type="button"
                            className="btn-secondary"
                            onClick={() => {
                                setRecords(before);
                                setBefore(null);
                            }}
                        >
                            撤销
                        </button>
                        <button type="button" className="btn-primary" onClick={finish}>
                            完成
                        </button>
                    </>
                ) : (
                    <button
                        type="button"
                        className="btn-primary"
                        onClick={() => {
                            const old = getRecords();
                            setRecords(merge(old, parcel.records));
                            setBefore(old);
                        }}
                    >
                        导入
                    </button>
                )}
            </div>
        </div>
    );
}

/* ── the camera ── */

type Eye = 'off' | 'on' | 'refused' | 'none';

/** A phone can't focus on what's right in front of it: twice as near, a code fills the square from a hand's breadth away. */
function comeCloser(stream: MediaStream) {
    const track = stream.getVideoTracks()[0];
    const zoom = (track.getCapabilities?.() as { zoom?: { min: number; max: number } } | undefined)?.zoom;
    if (!zoom || !window.matchMedia('(pointer: coarse)').matches) return;
    const now = (track.getSettings() as { zoom?: number }).zoom || zoom.min || 1;
    if (now * 2 <= zoom.max) void track.applyConstraints({ advanced: [{ zoom: now * 2 } as MediaTrackConstraintSet] }).catch(() => {});
}

/** The frame, from the middle of its top, clockwise, in a square of a hundred. */
const [EDGE, BEND] = [0.5, 4.1];
const FRAME = `M50 ${EDGE}H${100 - EDGE - BEND}a${BEND} ${BEND} 0 0 1 ${BEND} ${BEND}V${100 - EDGE - BEND}a${BEND} ${BEND} 0 0 1 ${-BEND} ${BEND}H${EDGE + BEND}a${BEND} ${BEND} 0 0 1 ${-BEND} ${-BEND}V${EDGE + BEND}a${BEND} ${BEND} 0 0 1 ${BEND} ${-BEND}Z`;

/** The camera's view, whose frame is drawn a stretch for each code read and
 *  closes once they're all in. */
function Scan({ of, got, problem, onText, onFile }: { of: number; got: number[]; problem?: string; onText: (text: string) => boolean; onFile: (file: File) => Promise<boolean> }) {
    const view = useRef<HTMLVideoElement>(null);
    const [eye, setEye] = useState<Eye>(() => (!navigator.mediaDevices?.getUserMedia ? 'none' : camera.wanted ? 'on' : 'off'));
    const [note, setNote] = useState('');
    const read = useRef(onText);
    read.current = onText;

    // Shut while the page is out of sight, and open again when it's back.
    const [seen, setSeen] = useState(!document.hidden);
    useEffect(() => {
        const look = () => setSeen(!document.hidden);
        document.addEventListener('visibilitychange', look);
        return () => document.removeEventListener('visibilitychange', look);
    }, []);

    useEffect(() => {
        if (!note) return;
        const t = window.setTimeout(() => setNote(''), 2500);
        return () => window.clearTimeout(t);
    }, [note]);

    useEffect(() => {
        if (eye !== 'on' || !seen) return;
        camera.wanted = false;
        let [over, timer, turn] = [false, 0, 0];
        let stream: MediaStream | undefined;
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
        const look = () => {
            const v = view.current;
            const side = v ? Math.min(v.videoWidth, v.videoHeight) : 0;
            if (v && side) {
                const n = Math.min(side, 1080);
                if (canvas.width !== n) canvas.width = canvas.height = n;
                ctx.drawImage(v, (v.videoWidth - side) / 2, (v.videoHeight - side) / 2, side, side, 0, 0, n, n);
                const text = readQr(ctx.getImageData(0, 0, n, n), [REACHES[turn++ % REACHES.length]]);
                if (text) setNote(read.current(text) ? '' : '这个二维码不包含本站导出的记录。');
            }
            timer = window.setTimeout(look, 30);
        };
        const start = async () => {
            try {
                stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } } });
            } catch (e) {
                if (!over) setEye((e as Error).name === 'NotFoundError' ? 'none' : 'refused');
                return;
            }
            if (over || !view.current) return stream.getTracks().forEach(t => t.stop());
            comeCloser(stream);
            view.current.srcObject = stream;
            await view.current.play().catch(() => {});
            if (!over) look();
        };
        void start();
        return () => {
            over = true;
            window.clearTimeout(timer);
            stream?.getTracks().forEach(t => t.stop());
        };
    }, [eye, seen]);

    const whole = of > 0 && got.length === of;
    return (
        <>
            <div className="carry-square scan" data-on={eye === 'on' || undefined}>
                {eye === 'on' ? (
                    <video ref={view} className="scan-view" playsInline muted autoPlay aria-label="相机" />
                ) : eye === 'none' ? (
                    <p className={`text-sm ${muted}`}>这台设备没有可用的相机。</p>
                ) : (
                    <button type="button" className="btn-secondary" onClick={() => setEye('on')}>
                        打开相机
                    </button>
                )}
                <svg viewBox="0 0 100 100" className="scan-frame" aria-hidden="true" style={{ '--of': of, '--share': whole ? 1 : 0.8 } as CSSProperties}>
                    {got.map(i => (
                        <path key={`${of}.${i}`} d={FRAME} pathLength={of} style={{ '--i': i } as CSSProperties} />
                    ))}
                </svg>
            </div>
            <p className={`scan-note ${muted}`} role="status">
                {note || problem || (eye === 'refused' ? '浏览器没有获得相机的使用权限，请在浏览器中允许本站使用相机。' : of > 1 ? <Roll className="tabular-nums" text={`${got.length} / ${of}`} /> : null)}
            </p>
            <div className="flex justify-center">
                <label className="btn-secondary">
                    选择文件或图片
                    <input
                        type="file"
                        accept="image/*,application/json,.json"
                        multiple
                        className="sr-only"
                        onChange={async e => {
                            const files = [...(e.target.files ?? [])];
                            e.target.value = '';
                            const file = files.find(f => !f.type.startsWith('image/'));
                            if (file) return setNote((await onFile(file)) ? '' : '这个文件不包含本站导出的记录。');
                            const all = await Promise.all(files.map(takePicture));
                            if (all.length) setNote(all.some(Boolean) ? '' : '这张图片不包含本站导出的二维码。');
                        }}
                    />
                </label>
            </div>
        </>
    );
}
