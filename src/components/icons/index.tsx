import { Icon, type IconProps, type IconComponent } from './Icon';
import type { GlyphName } from './glyphs';

export { Icon };
export type { IconProps, IconComponent, GlyphName };

/** A glyph as a component of its own, so a page can pass it around (a nav
 *  item's icon, a settings row's) the way it passes any component. */
function glyph(name: GlyphName, displayName: string): IconComponent {
    const Glyph: IconComponent = props => <Icon name={name} {...props} />;
    Glyph.displayName = displayName;
    return Glyph;
}

// Places
export const General = glyph('general', 'General');

// Actions
export const Close = glyph('close', 'Close');
export const Check = glyph('check', 'Check');
export const Retry = glyph('retry', 'Retry');
export const ArrowLeft = glyph('arrow-left', 'ArrowLeft');
export const ChevronRight = glyph('chevron-right', 'ChevronRight');
export const Search = glyph('search', 'Search');
export const Heart = glyph('heart', 'Heart');

// State
export const Info = glyph('info', 'Info');

// Things
export const Database = glyph('database', 'Database');
