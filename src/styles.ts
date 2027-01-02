/**
 * EffDnD v5 default styles
 */

import {
    ATTRS,
    DEFAULTS,
    SELECTORS,
    STYLESHEET_SYMBOL,
    STYLE_ID,
    VARS,
} from './constants';

const MARKER = `[${ATTRS.STYLED}]`;

const {
    TRIGGER,
    ITEM,
    TARGET,
    SCOPE
} = SELECTORS;
const { STATE } = ATTRS;

const ROOT = ':where(:root)';
const scoped = (selector: string): string => `${MARKER} ${selector},${MARKER}${selector}`;

/**
 * Default styles
 */
export const STYLES =
    `${ROOT}{${VARS.TRANSITION}:${DEFAULTS.TRANSITION};${VARS.THRESHOLD}:${DEFAULTS.THRESHOLD}px;` +
    `${VARS.SCROLL_THRESHOLD}:${DEFAULTS.SCROLL_THRESHOLD}px;${VARS.SCROLL_SPEED}:${DEFAULTS.SCROLL_SPEED}px}` +
    `@media screen and (prefers-reduced-motion:reduce){${ROOT}{${VARS.TRANSITION}:0ms linear}}` +
    `:where(${TRIGGER}){touch-action:none}` +
    `${scoped(TRIGGER)}{cursor:grab}` +
    `${scoped(`${ITEM}[${STATE}="passive"]`)}{opacity:.2}` +
    `${scoped(`${ITEM}[${STATE}="active"]`)}{opacity:.75;transition:translate var(${VARS.TRANSITION})}` +
    `${scoped(`${SCOPE}[${STATE}]`)}{box-shadow:0 0 1rem -.25rem currentColor}` +
    `${scoped(`${SCOPE}[${STATE}="passive"]`)}{opacity:.5}` +
    `${scoped(`${TARGET}[${STATE}="passive"]`)}{outline:.2rem dashed currentColor;outline-offset:.1rem}` +
    `${scoped(`${TARGET}[${STATE}="active"]`)}{outline:.2rem solid currentColor;outline-offset:.1rem}`;

/**
 * Construct the stylesheet once per page
 */
const createSheet = (): CSSStyleSheet | null => {
    if (typeof CSSStyleSheet === 'undefined') return null;
    try {
        const sheet = new CSSStyleSheet();
        if (typeof sheet.replaceSync !== 'function') return null;
        sheet.replaceSync(STYLES);
        return sheet;
    } catch {
        // some browsers expose the constructor but throw on `new`
        return null;
    }
};

/**
 * Adopt the default stylesheet into a document
 * @description
 * `false` when the document cannot adopt stylesheets
 * or the stylesheet cannot be constructed
 */
const tryAdopt = (doc: Document): boolean => {
    if (!Array.isArray(doc.adoptedStyleSheets)) return false;
    const registry = globalThis as unknown as Record<symbol, CSSStyleSheet | undefined>;
    const sheet = registry[STYLESHEET_SYMBOL] ?? createSheet();
    if (!sheet) return false;
    registry[STYLESHEET_SYMBOL] = sheet;
    if (!doc.adoptedStyleSheets.includes(sheet)) doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, sheet];
    return true;
};

/**
 * Adopt the default stylesheet once per document
 */
export const adoptStyles = (doc: Document): void => {
    if (tryAdopt(doc)) return;
    if (doc.getElementById(STYLE_ID)) return;
    const style = doc.createElement('style');
    style.id = STYLE_ID;
    style.textContent = STYLES;
    (doc.head ?? doc.documentElement)?.appendChild(style);
};
