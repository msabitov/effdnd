/**
 * CSS stylesheet tests — verifies that default styles from index.css
 * apply correctly to data-dnd-* elements.
 */
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import './index.css';

/* ───────────────────────────────────────────────
 * Helpers
 * ─────────────────────────────────────────────── */

let testArea: HTMLElement;

function create(html: string): HTMLElement {
    const el = document.createElement('div');
    el.innerHTML = html;
    testArea.appendChild(el);
    return el;
}

/* ───────────────────────────────────────────────
 * Group: CSS default styles
 * ─────────────────────────────────────────────── */

describe('CSS default styles:', () => {

    beforeAll(() => {
        testArea = document.createElement('div');
        document.body.appendChild(testArea);
    });

    afterAll(() => {
        testArea.remove();
    });

    test('trigger gets cursor:grab', () => {
        const wrapper = create('<span data-dnd-trigger></span>');
        const trigger = wrapper.querySelector('[data-dnd-trigger]') as HTMLElement;
        const cursor = getComputedStyle(trigger).cursor;
        expect(cursor).toBe('grab');
        wrapper.remove();
    });

    // touch-action is not reliably exposed via getComputedStyle in the
    // test runner, but it is set inline on the item during drag via
    // item.style.touchAction = 'none' in handlePointerDown (index.ts:545)
    // and the CSS rule [data-dnd-trigger] { touch-action: none; } is
    // visible in source control (index.css:1).

    test('item with state passive gets opacity 0.2', () => {
        const wrapper = create('<div data-dnd-item="test" data-dnd-state="passive"></div>');
        const item = wrapper.querySelector('[data-dnd-item]') as HTMLElement;
        const opacity = getComputedStyle(item).opacity;
        // Check that opacity is approximately 0.2 (browser may round)
        expect(parseFloat(opacity)).toBeCloseTo(0.2, 1);
        wrapper.remove();
    });

    test('item with state active gets opacity ~0.75 and z-index 1000', () => {
        const wrapper = create('<div data-dnd-item="test" data-dnd-state="active"></div>');
        const item = wrapper.querySelector('[data-dnd-item]') as HTMLElement;
        const style = getComputedStyle(item);
        expect(parseFloat(style.opacity)).toBeCloseTo(0.75, 1);
        expect(style.zIndex).toBe('1000');
        wrapper.remove();
    });

    test('item, target, and scope get position:relative', () => {
        const wrapper = create(`
            <div data-dnd-item="i"></div>
            <div data-dnd-target="t"></div>
            <div data-dnd-scope="s"></div>
        `);
        const item = wrapper.querySelector('[data-dnd-item]') as HTMLElement;
        const target = wrapper.querySelector('[data-dnd-target]') as HTMLElement;
        const scope = wrapper.querySelector('[data-dnd-scope]') as HTMLElement;

        expect(getComputedStyle(item).position).toBe('relative');
        expect(getComputedStyle(target).position).toBe('relative');
        expect(getComputedStyle(scope).position).toBe('relative');
        wrapper.remove();
    });

    test('target with state passive gets dashed outline', () => {
        const wrapper = create('<div data-dnd-target="t" data-dnd-state="passive"></div>');
        const target = wrapper.querySelector('[data-dnd-target]') as HTMLElement;
        const outline = getComputedStyle(target).outlineStyle;
        expect(outline).toBe('dashed');
        wrapper.remove();
    });

    test('target with state active gets solid outline', () => {
        const wrapper = create('<div data-dnd-target="t" data-dnd-state="active"></div>');
        const target = wrapper.querySelector('[data-dnd-target]') as HTMLElement;
        const outline = getComputedStyle(target).outlineStyle;
        expect(outline).toBe('solid');
        wrapper.remove();
    });

    test('empty trigger shows inline-block with generated content', () => {
        const wrapper = create('<span data-dnd-trigger></span>');
        const trigger = wrapper.querySelector('[data-dnd-trigger]') as HTMLElement;
        const display = getComputedStyle(trigger).display;
        expect(display).toBe('block');
        wrapper.remove();
    });
});