/**
 * Default styles tests
 */
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import {
    ATTRS,
    DEFAULTS,
    SELECTORS,
    STATES,
    STYLESHEET_SYMBOL,
    STYLE_ID,
    VARS,
} from '../src/constants';
import { adoptStyles, STYLES } from '../src/styles';
import '../src/index';

const STATE_ACTIVE = `${ATTRS.STATE}="${STATES.ACTIVE}"`;
const STATE_PASSIVE = `${ATTRS.STATE}="${STATES.PASSIVE}"`;
const STYLED_ON = ATTRS.STYLED;

const TRIGGER_STYLE = {
    cursor: 'grab',
    touchAction: 'none',
};

const ITEM_STYLE = {
    passive: {
        opacity: 0.2,
    },
    active: {
        opacity: 0.75,
    },
};

const SCOPE_STYLE = {
    passive: {
        opacity: '0.5',
    },
    active: {
        opacity: '1',
    },
};

const TARGET_STYLE = {
    passive: {
        outlineStyle: 'dashed',
    },
    active: {
        outlineStyle: 'solid',
    },
};

const VARIABLES = {
    transition: DEFAULTS.TRANSITION,
    threshold: DEFAULTS.THRESHOLD + 'px',
    scrollThreshold: DEFAULTS.SCROLL_THRESHOLD + 'px',
    scrollSpeed: DEFAULTS.SCROLL_SPEED + 'px',
};

describe('Styles', () => {
    let testArea: HTMLElement;

    const create = (html: string) => {
        const wrapper = document.createElement('div');
        wrapper.innerHTML = html;
        testArea.appendChild(wrapper);

        const query = (selector: string) => wrapper.querySelector(selector) as HTMLElement;

        return {
            wrapper,
            queryItem: () => query(SELECTORS.ITEM),
            queryTrigger: () => query(SELECTORS.TRIGGER),
            queryTarget: () => query(SELECTORS.TARGET),
            queryScope: () => query(SELECTORS.SCOPE),
        };
    };

    const content = (element: Element) => getComputedStyle(element, '::after').content;

    beforeAll(() => {
        testArea = document.createElement('div');
        document.body.appendChild(testArea);
    });

    afterAll(() => {
        testArea.remove();
    });

    describe('Adoption', () => {
        test('the sheet is adopted by the document', () => {
            expect(document.adoptedStyleSheets.length).toBeGreaterThan(0);
        });

        test('adoptStyles() is idempotent', () => {
            const length = document.adoptedStyleSheets.length;
            adoptStyles(document);
            adoptStyles(document);
            expect(document.adoptedStyleSheets.length).toBe(length);
        });

        test('falls back to a style element without CSSStyleSheet', () => {
            const registry = globalThis as unknown as Record<symbol, CSSStyleSheet | undefined>;
            const saved = registry[STYLESHEET_SYMBOL];

            delete registry[STYLESHEET_SYMBOL];
            vi.stubGlobal('CSSStyleSheet', undefined);
            try {
                adoptStyles(document);
                const style = document.getElementById(STYLE_ID);
                expect(style?.textContent).toBe(STYLES);

                // a second call must not duplicate the element
                adoptStyles(document);
                expect(document.querySelectorAll('#' + STYLE_ID).length).toBe(1);
            } finally {
                vi.unstubAllGlobals();
                registry[STYLESHEET_SYMBOL] = saved;
                document.getElementById(STYLE_ID)?.remove();
            }
        });

        test('falls back when the CSSStyleSheet constructor throws', () => {
            const registry = globalThis as unknown as Record<symbol, CSSStyleSheet | undefined>;
            const saved = registry[STYLESHEET_SYMBOL];

            delete registry[STYLESHEET_SYMBOL];
            vi.stubGlobal('CSSStyleSheet', class {
                constructor() {
                    throw new TypeError('Illegal constructor');
                }
            });
            try {
                adoptStyles(document);
                const style = document.getElementById(STYLE_ID);
                expect(style?.textContent).toBe(STYLES);
            } finally {
                vi.unstubAllGlobals();
                registry[STYLESHEET_SYMBOL] = saved;
                document.getElementById(STYLE_ID)?.remove();
            }
        });

        test('falls back when adoptedStyleSheets is unavailable', () => {
            const registry = globalThis as unknown as Record<symbol, CSSStyleSheet | undefined>;
            const saved = registry[STYLESHEET_SYMBOL];
            const appendChild = vi.fn();
            const fakeDoc = {
                adoptedStyleSheets: undefined,
                getElementById: () => null,
                createElement: () => ({ id: '', textContent: '' }),
                head: { appendChild },
                documentElement: null,
            } as unknown as Document;

            delete registry[STYLESHEET_SYMBOL];
            try {
                adoptStyles(fakeDoc);
                expect(appendChild).toHaveBeenCalledOnce();
                expect(appendChild.mock.calls[0][0]).toMatchObject({
                    id: STYLE_ID,
                    textContent: STYLES,
                });
            } finally {
                registry[STYLESHEET_SYMBOL] = saved;
            }
        });

        test('every rule parses', () => {
            const sheet = new CSSStyleSheet();
            sheet.replaceSync(STYLES);

            const count = (rules: CSSRuleList): number =>
                [...rules].reduce(
                    (total, rule) => total + 1 + ('cssRules' in rule ? count((rule as CSSGroupingRule).cssRules) : 0),
                    0,
                );

            expect(count(sheet.cssRules)).toBe(STYLES.split('{').length - 1);
        });
    });

    describe('Trigger', () => {
        test(`touch-action is always ${TRIGGER_STYLE.touchAction}`, () => {
            const { wrapper, queryTrigger } = create(`<span ${ATTRS.TRIGGER}></span>`);
            expect(getComputedStyle(queryTrigger()).touchAction).toBe(TRIGGER_STYLE.touchAction);
            wrapper.remove();
        });

        test(`cursor:${TRIGGER_STYLE.cursor} requires the marker on the element or its ancestor`, () => {
            const { wrapper } = create(`
                <span ${ATTRS.TRIGGER}></span>
                <div ${STYLED_ON}><span ${ATTRS.TRIGGER}></span></div>
                <span ${ATTRS.TRIGGER} ${STYLED_ON}></span>
            `);
            const [bare, inherited, own] = wrapper.querySelectorAll(SELECTORS.TRIGGER);

            expect(getComputedStyle(bare).cursor).not.toBe(TRIGGER_STYLE.cursor);
            expect(getComputedStyle(inherited).cursor).toBe(TRIGGER_STYLE.cursor);
            // the marker styles the element that carries it as well as its subtree
            expect(getComputedStyle(own).cursor).toBe(TRIGGER_STYLE.cursor);
            wrapper.remove();
        });

        test('keeps the display of its element', () => {
            const { wrapper, queryTrigger } = create(`<span ${ATTRS.TRIGGER} ${STYLED_ON}></span>`);
            // the stylesheet must not turn an inline trigger into a block
            expect(getComputedStyle(queryTrigger()).display).toBe('inline');
            wrapper.remove();
        });
    });

    describe('Styled marker', () => {
        test('an unknown token behaves like the empty one', () => {
            const { wrapper, queryTrigger } = create(`
                <div ${ATTRS.STYLED}="typo"><span ${ATTRS.TRIGGER}></span></div>
            `);
            expect(getComputedStyle(queryTrigger()).cursor).toBe(TRIGGER_STYLE.cursor);
            wrapper.remove();
        });

        test('styles the element that carries it', () => {
            const { wrapper } = create(`<div ${ATTRS.STYLED} ${ATTRS.ITEM} ${STATE_PASSIVE}></div>`);
            const own = wrapper.querySelector(SELECTORS.ITEM) as HTMLElement;
            expect(parseFloat(getComputedStyle(own).opacity)).toBeCloseTo(ITEM_STYLE.passive.opacity, 1);
            wrapper.remove();
        });
    });

    describe('Item', () => {
        test(`passive is dimmed to ${ITEM_STYLE.passive.opacity}`, () => {
            const { wrapper, queryItem } = create(`<div ${STYLED_ON}><div ${ATTRS.ITEM} ${STATE_PASSIVE}></div></div>`);
            expect(parseFloat(getComputedStyle(queryItem()).opacity)).toBeCloseTo(ITEM_STYLE.passive.opacity, 1);
            wrapper.remove();
        });

        test(`active is translucent at ${ITEM_STYLE.active.opacity}`, () => {
            const { wrapper, queryItem } = create(`<div ${STYLED_ON}><div ${ATTRS.ITEM} ${STATE_ACTIVE}></div></div>`);
            expect(parseFloat(getComputedStyle(queryItem()).opacity)).toBeCloseTo(ITEM_STYLE.active.opacity, 1);
            wrapper.remove();
        });

        test(`active transitions translate via ${VARS.TRANSITION} without a delay`, () => {
            const { wrapper, queryItem } = create(`<div ${STYLED_ON}><div ${ATTRS.ITEM} ${STATE_ACTIVE}></div></div>`);
            const style = getComputedStyle(queryItem());
            expect(style.transitionProperty).toContain('translate');
            expect(style.transitionDuration).toBe('0.1s');
            expect(style.transitionDelay).toBe('0s');
            wrapper.remove();
        });
    });

    describe('Target', () => {
        test(`passive is ${TARGET_STYLE.passive.outlineStyle}`, () => {
            const { wrapper, queryTarget } = create(`<div ${STYLED_ON}><div ${ATTRS.TARGET} ${STATE_PASSIVE}></div></div>`);
            const style = getComputedStyle(queryTarget());

            expect(style.outlineStyle).toBe(TARGET_STYLE.passive.outlineStyle);
            // the ring sits outside the box, so it never covers the content
            expect(parseFloat(style.outlineOffset)).toBeGreaterThan(0);
            wrapper.remove();
        });

        test(`active is ${TARGET_STYLE.active.outlineStyle}`, () => {
            const { wrapper, queryTarget } = create(`<div ${STYLED_ON}><div ${ATTRS.TARGET} ${STATE_ACTIVE}></div></div>`);
            const style = getComputedStyle(queryTarget());

            expect(style.outlineStyle).toBe(TARGET_STYLE.active.outlineStyle);
            expect(parseFloat(style.outlineOffset)).toBeGreaterThan(0);
            wrapper.remove();
        });
    });

    describe('Scope', () => {
        test(`passive is dimmed to ${SCOPE_STYLE.passive.opacity}`, () => {
            const { wrapper, queryScope } = create(`<div ${STYLED_ON}><div ${ATTRS.SCOPE} ${STATE_PASSIVE}></div></div>`);
            // `passive` means the pointer has left the sandbox
            expect(getComputedStyle(queryScope()).opacity).toBe(SCOPE_STYLE.passive.opacity);
            wrapper.remove();
        });

        test(`active keeps opacity:${SCOPE_STYLE.active.opacity}`, () => {
            const { wrapper, queryScope } = create(`<div ${STYLED_ON}><div ${ATTRS.SCOPE} ${STATE_ACTIVE}></div></div>`);
            // `active` means the pointer is inside the sandbox
            expect(getComputedStyle(queryScope()).opacity).toBe(SCOPE_STYLE.active.opacity);
            wrapper.remove();
        });
    });

    describe('Variables', () => {
        test(':root declares every default variable', () => {
            const style = getComputedStyle(document.documentElement);
            // configuration stays available without the marker
            expect(style.getPropertyValue(VARS.TRANSITION).trim()).toBe(VARIABLES.transition);
            expect(style.getPropertyValue(VARS.THRESHOLD).trim()).toBe(VARIABLES.threshold);
            expect(style.getPropertyValue(VARS.SCROLL_THRESHOLD).trim()).toBe(VARIABLES.scrollThreshold);
            expect(style.getPropertyValue(VARS.SCROLL_SPEED).trim()).toBe(VARIABLES.scrollSpeed);
        });

        test(`${ATTRS.SCROLL} inherits the scroll variables from :root`, () => {
            const { wrapper, queryScope } = create(`<div ${ATTRS.SCROLL} ${ATTRS.SCOPE}></div>`);
            const style = getComputedStyle(queryScope());
            expect(style.getPropertyValue(VARS.SCROLL_THRESHOLD).trim()).toBe(VARIABLES.scrollThreshold);
            expect(style.getPropertyValue(VARS.SCROLL_SPEED).trim()).toBe(VARIABLES.scrollSpeed);
            wrapper.remove();
        });
    });
});
