import type { ReactNode } from 'react';
import { ChevronRight } from './icons';
import { rowBleed } from './SettingsListItem';

/* The rows Settings is made of, and the pages that belong to it. */

export const rowBase = 'w-full min-h-14 flex items-center justify-between gap-4 py-3.5 text-start';
export const rowLabel = 'text-sm text-[var(--text)]';
export const rowValue = 'flex items-center gap-1 text-sm text-[var(--text-muted)]';
export const muted = 'text-[var(--text-muted)]';
/** A row that can't be pressed now: its words fade, not the line above them. */
export const rowOff = 'row-bleed cursor-not-allowed [&>*]:opacity-45';

export const SectionHeading = ({ title }: { title: string }) => <h2 className="group-heading mb-1">{title}</h2>;

export const NavRow = ({ label, value, disabled, onClick }: { label: string; value?: ReactNode; disabled?: boolean; onClick: () => void }) => (
    <button type="button" onClick={onClick} disabled={disabled} className={`${rowBase} ${disabled ? rowOff : rowBleed}`}>
        <span className={rowLabel}>{label}</span>
        <span className={rowValue}>
            {value}
            <ChevronRight size={18} className="opacity-70" />
        </span>
    </button>
);

export const FactRow = ({ label, value }: { label: string; value: string }) => (
    <div className={rowBase}>
        <span className={`shrink-0 ${rowLabel}`}>{label}</span>
        <span className={`text-end text-sm ${muted}`}>{value}</span>
    </div>
);
