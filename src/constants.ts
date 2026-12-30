/**
 * EffDnD v5 constants
 */

const LIBRARY = 'effdnd';
const PREFIX = 'data-dnd-';
const VAR_PREFIX = '--' + LIBRARY + '-';

export const DIVIDERS = {
    ENTRY: ';',
    PAIR: ':',
    LIST: ',',
} as const;

export const ATTRS = {
    SCOPE: PREFIX + 'scope',
    ITEM: PREFIX + 'item',
    TRIGGER: PREFIX + 'trigger',
    TARGET: PREFIX + 'target',
    SCROLL: PREFIX + 'scroll',
    DISABLED: PREFIX + 'disabled',
    STATE: PREFIX + 'state',
    STYLED: PREFIX + 'styled',
} as const;

export const SELECTORS = {
    SCOPE: `[${ATTRS.SCOPE}]`,
    ITEM: `[${ATTRS.ITEM}]`,
    TRIGGER: `[${ATTRS.TRIGGER}]`,
    TARGET: `[${ATTRS.TARGET}]`,
    SCROLL: `[${ATTRS.SCROLL}]`,
    DISABLED: `[${ATTRS.DISABLED}]`,
    STYLED: `[${ATTRS.STYLED}]`,
} as const;

export const STATES = {
    ACTIVE: 'active',
    PASSIVE: 'passive',
} as const;

export const ACTIONS = {
    APPEND: 'append',
    PREPEND: 'prepend',
    REMOVE: 'remove',
    REORDER: 'reorder',
    KEEP: 'keep',
} as const;

export const EVENT = LIBRARY;

export const STYLE_ID = LIBRARY + '-styles';

export const STYLESHEET_SYMBOL = Symbol.for(STYLE_ID);

export const PHASES = {
    DRAG_START: 'dragstart',
    DRAG: 'drag',
    DRAG_ENTER: 'dragenter',
    DRAG_LEAVE: 'dragleave',
    DROP: 'drop',
    DRAG_END: 'dragend',
} as const;

export const VARS = {
    TRANSITION: VAR_PREFIX + 'transition',
    THRESHOLD: VAR_PREFIX + 'threshold',
    SCROLL_THRESHOLD: VAR_PREFIX + 'scroll-threshold',
    SCROLL_SPEED: VAR_PREFIX + 'scroll-speed',
} as const;

export const DEFAULTS = {
    TRANSITION: '100ms linear',
    THRESHOLD: 4,
    SCROLL_THRESHOLD: 32,
    SCROLL_SPEED: 12,
} as const;
