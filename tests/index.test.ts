import { afterEach, describe, expect, test, vi } from 'vitest';
import { ACTIONS, ATTRS, EVENT, PHASES, SELECTORS, STATES, VARS } from '../src/constants';
import { isSleeping, sleep, wakeup } from '../src/index';
import {
    getItem,
    getItemPeers,
    getScope,
    getTargets,
    moveBy,
    moveTo,
    onDrag,
    onDragEnd,
    onDragEnter,
    onDragLeave,
    onDragStart,
    onDrop,
    reset,
} from '../src/utils';

describe('Client', () => {
    let mountedWrappers: HTMLElement[] = [];

    const scope = (params = '', attrs = '', ...children: string[]): string =>
        `<div ${ATTRS.SCOPE}="${params}" ${attrs}>${children.join('')}</div>`;

    const item = (params = '', attrs = '', ...children: string[]): string =>
        `<div ${ATTRS.ITEM}="${params}" ${attrs}>${children.join('')}</div>`;

    const trigger = (params = '', attrs = '', text = '⠿'): string =>
        `<span ${ATTRS.TRIGGER}="${params}" ${attrs}>${text}</span>`;

    const target = (params = '', attrs = '', text = 'T'): string =>
        `<div ${ATTRS.TARGET}="${params}" ${attrs}>${text}</div>`;

    const appendWrapper = (html: string): HTMLElement => {
        const wrapper = document.createElement('div');
        wrapper.style.cssText = 'position:fixed;top:0;left:0;z-index:1;';
        wrapper.innerHTML = html;
        document.body.appendChild(wrapper);
        mountedWrappers.push(wrapper);
        return wrapper;
    };

    const query = <T extends HTMLElement>(root: ParentNode, selector: string): T =>
        root.querySelector<T>(selector)!;

    const queryAll = <T extends HTMLElement>(root: ParentNode, selector: string): T[] =>
        [...root.querySelectorAll<T>(selector)];

    const items = (root: ParentNode): HTMLElement[] => queryAll(root, SELECTORS.ITEM);
    const triggers = (root: ParentNode): HTMLElement[] => queryAll(root, SELECTORS.TRIGGER);
    const targets = (root: ParentNode): HTMLElement[] => queryAll(root, SELECTORS.TARGET);

    const pointerDown = (element: HTMLElement, clientX: number, clientY: number, extra: object = {}) =>
        element.dispatchEvent(new PointerEvent('pointerdown', {
            button: 0, clientX, clientY, bubbles: true, cancelable: true, ...extra,
        }));

    const pointerMove = (clientX: number, clientY: number) =>
        document.body.dispatchEvent(new PointerEvent('pointermove', {
            button: 0, clientX, clientY, bubbles: true, cancelable: true,
        }));

    const pointerUp = (clientX: number, clientY: number) =>
        document.body.dispatchEvent(new PointerEvent('pointerup', {
            button: 0, clientX, clientY, bubbles: true, cancelable: true,
        }));

    const pointerCancel = () =>
        document.body.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true }));

    const losePointerCapture = () =>
        document.body.dispatchEvent(new PointerEvent('lostpointercapture', { bubbles: true }));

    const loseCaptureOn = (element: HTMLElement) =>
        element.dispatchEvent(new PointerEvent('lostpointercapture', { bubbles: true }));

    const touch = (type: string, element: EventTarget, clientX: number, clientY: number) =>
        element.dispatchEvent(new PointerEvent(type, {
            button: 0,
            clientX,
            clientY,
            pointerType: 'touch',
            isPrimary: true,
            bubbles: true,
            cancelable: true,
        }));

    const keyDown = (key: string, extra: object = {}) =>
        document.body.dispatchEvent(new KeyboardEvent('keydown', {
            key, bubbles: true, cancelable: true, ...extra,
        }));

    const centerOf = (element: HTMLElement) => {
        const { top, bottom, left, right } = element.getBoundingClientRect();
        return { x: (left + right) / 2, y: (top + bottom) / 2 };
    };

    const releasePointer = () => pointerUp(0, 0);

    const nextFrame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));

    const flowChildren = (zone: HTMLElement): HTMLElement[] =>
        [...zone.children]
            .filter(child => child.getAttribute(ATTRS.STATE) !== STATES.ACTIVE) as HTMLElement[];

    const itemOrder = (zone: HTMLElement): HTMLElement[] =>
        flowChildren(zone).filter(child => child.hasAttribute(ATTRS.ITEM));

    const itemIndex = (zone: HTMLElement, card: HTMLElement): number =>
        flowChildren(zone).indexOf(card);

    const dragToTarget = (triggerElement: HTMLElement, targetElement: HTMLElement) => {
        const from = centerOf(triggerElement);
        const to = centerOf(targetElement);
        pointerDown(triggerElement, from.x, from.y);
        pointerMove(to.x, to.y);
        pointerUp(to.x, to.y);
    };

    afterEach(() => {
        releasePointer();
        for (const wrapper of mountedWrappers) wrapper.remove();
        mountedWrappers = [];
    });

    describe('Actors', () => {
        test('getItem() finds the closest item', () => {
            const wrapper = appendWrapper(scope('name:board', '', item('name:card-1', '', trigger())));

            expect(getItem(query(wrapper, SELECTORS.TRIGGER))).toBe(query(wrapper, SELECTORS.ITEM));
        });

        test('getItem() without an item ancestor', () => {
            const wrapper = appendWrapper(trigger());

            expect(getItem(query(wrapper, SELECTORS.TRIGGER))).toBeNull();
        });

        test('getItem() resolves a named item', () => {
            const wrapper = appendWrapper(scope('name:board', '',
                item('name:card-3', '', item('', '', trigger('item:card-3;scope:*;target:trash')))));

            expect(getItem(query(wrapper, SELECTORS.TRIGGER))).toBe(items(wrapper)[0]);
        });

        test('getItem() accepts the trigger itself as the item', () => {
            const wrapper = appendWrapper(item('name:self', ATTRS.TRIGGER));
            const element = query(wrapper, SELECTORS.ITEM);

            expect(getItem(element)).toBe(element);
        });

        test('getItem() for a disabled trigger', () => {
            const wrapper = appendWrapper(scope('name:off', ATTRS.DISABLED,
                item('name:card-off', '', trigger())));

            expect(getItem(query(wrapper, SELECTORS.TRIGGER))).toBeNull();
        });

        test('getItem(null)', () => {
            expect(getItem(null)).toBeNull();
        });

        test('getScope() finds the closest scope', () => {
            const wrapper = appendWrapper(scope('name:board', '', item('name:card', '', trigger())));

            expect(getScope(query(wrapper, SELECTORS.TRIGGER))).toBe(query(wrapper, SELECTORS.SCOPE));
        });

        test('getScope() falls back to the root', () => {
            const wrapper = appendWrapper(trigger());

            expect(getScope(query(wrapper, SELECTORS.TRIGGER))).toBe(document.body);
        });

        test('getScope() with scope:*', () => {
            const wrapper = appendWrapper(scope('name:board', '',
                item('name:card', '', trigger('scope:*'))));

            expect(getScope(query(wrapper, SELECTORS.TRIGGER))).toBe(document.body);
        });

        test('getScope() honours scope:name', () => {
            const wrapper = appendWrapper(scope('name:named', '', trigger('scope:named')));

            expect(getScope(query(wrapper, SELECTORS.TRIGGER))).toBe(query(wrapper, SELECTORS.SCOPE));
        });

        test('getScope() rejects an unknown name', () => {
            const wrapper = appendWrapper(trigger('scope:nonexistent'));

            expect(getScope(query(wrapper, SELECTORS.TRIGGER))).toBeNull();
        });

        test('getScope() for a disabled trigger', () => {
            const wrapper = appendWrapper(scope('name:off', ATTRS.DISABLED,
                item('name:card', '', trigger())));

            expect(getScope(query(wrapper, SELECTORS.TRIGGER))).toBeNull();
        });

        test('getScope(null)', () => {
            expect(getScope(null)).toBeNull();
        });

        test('getTargets() returns every target', () => {
            const wrapper = appendWrapper(scope('name:board', '',
                item('name:card', '', trigger()),
                target(), target(), target('name:trash')));

            expect(getTargets(query(wrapper, SELECTORS.TRIGGER))).toEqual(targets(wrapper));
        });

        test('getTargets() filters by name', () => {
            const wrapper = appendWrapper(scope('name:board', '',
                item('name:card', '', trigger('target:trash')),
                target(), target('name:trash')));

            expect(getTargets(query(wrapper, SELECTORS.TRIGGER))).toEqual([targets(wrapper)[1]]);
        });

        test('getTargets() accepts a name list', () => {
            const wrapper = appendWrapper(scope('name:filtered', '',
                item('name:card', '', trigger('target:alpha,beta')),
                target('name:alpha'), target('name:beta'), target('name:gamma')));

            expect(getTargets(query(wrapper, SELECTORS.TRIGGER))).toEqual(targets(wrapper).slice(0, 2));
        });

        test('getTargets() with no match', () => {
            const wrapper = appendWrapper(scope('name:board', '',
                item('name:card', '', trigger('target:unknown'))));

            expect(getTargets(query(wrapper, SELECTORS.TRIGGER))).toEqual([]);
        });

        test('getTargets() excludes an inner target', () => {
            const wrapper = appendWrapper(scope('name:reparent', '',
                item('name:reparented', '', target(`action:${ACTIONS.APPEND}`, '', 'inner'), trigger()),
                target(`action:${ACTIONS.APPEND}`, '', 'outer')));

            expect(getTargets(query(wrapper, SELECTORS.TRIGGER))).toEqual([targets(wrapper)[1]]);
        });

        test('getTargets() keeps an outer target', () => {
            const wrapper = appendWrapper(scope('name:reparent', `${ATTRS.TARGET}="action:${ACTIONS.APPEND}"`,
                item('name:reparented', '', trigger())));

            expect(getTargets(query(wrapper, SELECTORS.TRIGGER))).toEqual([query(wrapper, SELECTORS.SCOPE)]);
        });

        test('getTargets() keeps an outer remove target', () => {
            const wrapper = appendWrapper(scope('name:reparent', `${ATTRS.TARGET}="action:${ACTIONS.REMOVE}"`,
                item('name:reparented', '', trigger())));

            expect(getTargets(query(wrapper, SELECTORS.TRIGGER))).toEqual([query(wrapper, SELECTORS.SCOPE)]);
        });

        test('getTargets() excludes a disabled target', () => {
            const wrapper = appendWrapper(scope('name:board', '',
                item('name:card', '', trigger()),
                target(), target('', ATTRS.DISABLED), target('name:trash')));

            expect(getTargets(query(wrapper, SELECTORS.TRIGGER)))
                .toEqual([targets(wrapper)[0], targets(wrapper)[2]]);
        });

        test('getItemPeers() returns the siblings', () => {
            const wrapper = appendWrapper(scope('name:board', '',
                item('name:card', '', trigger()), item('name:sibling')));
            const [card, sibling] = items(wrapper);

            expect(getItemPeers(card)).toEqual([card, sibling]);
        });

        test('getItemPeers() excludes a clone', () => {
            const wrapper = appendWrapper(scope('name:board', '', item('name:card', '', trigger())));
            const card = items(wrapper)[0];
            const clone = card.cloneNode() as HTMLElement;
            clone.setAttribute(ATTRS.STATE, STATES.ACTIVE);
            card.parentElement!.appendChild(clone);

            expect(getItemPeers(card)).not.toContain(clone);
        });

        test('getItemPeers() without a parent', () => {
            const isolated = document.createElement('div');
            isolated.setAttribute(ATTRS.ITEM, 'name:isolated');

            expect(getItemPeers(isolated)).toEqual([isolated]);
        });

        test('getItemPeers(null)', () => {
            expect(getItemPeers(null)).toEqual([]);
        });

        test('getItemPeers() for a non-item', () => {
            const wrapper = appendWrapper(trigger());

            expect(getItemPeers(query(wrapper, SELECTORS.TRIGGER))).toEqual([]);
        });
    });

    describe('Actions', () => {
        test('moveBy() adds a delta', () => {
            const wrapper = appendWrapper(item('name:card'));
            const card = query(wrapper, SELECTORS.ITEM);

            moveBy(card, { x: 10, y: 20 });
            expect(card.style.translate).toBe('10px 20px');
            moveBy(card, { x: 15, y: -17 });
            expect(card.style.translate).toBe('25px 3px');
            moveBy(card, { x: -25, y: -3 });
            expect(card.style.translate).toBe('0px');
            moveBy(card, { x: 5 });
            expect(card.style.translate).toBe('5px');
            moveBy(card, { y: 7 });
            expect(card.style.translate).toBe('5px 7px');
        });

        test(`moveBy() without ${ATTRS.ITEM}`, () => {
            const wrapper = appendWrapper(trigger());
            const span = query(wrapper, SELECTORS.TRIGGER);

            moveBy(span, { x: 15, y: -10 });

            expect(span.style.translate).toBe('');
        });

        test('moveTo() sets an absolute offset', () => {
            const wrapper = appendWrapper(item('name:card'));
            const card = query(wrapper, SELECTORS.ITEM);

            moveTo(card, { x: 100, y: 200 });
            expect(card.style.translate).toBe('100px 200px');
            moveTo(card, {});
            expect(card.style.translate).toBe('0px');
        });

        test(`moveTo() without ${ATTRS.ITEM}`, () => {
            const wrapper = appendWrapper(trigger());
            const span = query(wrapper, SELECTORS.TRIGGER);

            moveTo(span, { x: 80, y: -200 });

            expect(span.style.translate).toBe('');
        });

        test('reset() clears the offset', () => {
            const wrapper = appendWrapper(item('name:card'));
            const card = query(wrapper, SELECTORS.ITEM);
            card.style.translate = '100px 50px';

            reset(card);

            expect(card.style.translate).toBe('');
        });

        test(`reset() without ${ATTRS.ITEM}`, () => {
            const wrapper = appendWrapper(trigger());
            const span = query(wrapper, SELECTORS.TRIGGER);
            span.style.translate = '100px 50px';

            reset(span);

            expect(span.style.translate).toBe('100px 50px');
        });
    });

    describe('Disabled', () => {
        test('blocks the drag', () => {
            const wrapper = appendWrapper(scope('name:disabled', '',
                item('name:card', 'style="height:30px;"', trigger('', ATTRS.DISABLED)),
                target('', 'style="height:30px;"')));
            const card = query(wrapper, SELECTORS.ITEM);
            const triggerElement = query(wrapper, SELECTORS.TRIGGER);
            const onDragStartFn = vi.fn();
            const off = onDragStart(onDragStartFn);
            const from = centerOf(triggerElement);

            pointerDown(triggerElement, from.x, from.y);
            pointerMove(from.x + 40, from.y + 40);

            expect(card.hasAttribute(ATTRS.STATE)).toBe(false);
            expect(queryAll(wrapper, `[${ATTRS.STATE}="${STATES.ACTIVE}"]`)).toHaveLength(0);
            expect(onDragStartFn).not.toHaveBeenCalled();

            pointerUp(from.x + 40, from.y + 40);
            off();
        });
    });

    describe('Auto-scroll', () => {
        test('scrolls near the bottom edge', async () => {
            const wrapper = appendWrapper(`
                <div ${ATTRS.SCROLL}
                    style="${VARS.SCROLL_THRESHOLD}:30px;${VARS.SCROLL_SPEED}:20px;width:200px;height:60px;overflow:auto;">
                    ${scope('name:scroll', '',
                        item('name:card', 'style="height:30px;"', trigger()),
                        '<div style="height:300px;">spacer</div>')}
                </div>
            `);
            const container = wrapper.firstElementChild as HTMLElement;
            const triggerElement = query(wrapper, SELECTORS.TRIGGER);
            const from = centerOf(triggerElement);
            const rect = container.getBoundingClientRect();

            expect(container.scrollTop).toBe(0);
            pointerDown(triggerElement, from.x, from.y);
            pointerMove(from.x, rect.bottom + 10);
            for (let i = 0; i < 5; i++) await nextFrame();

            expect(container.scrollTop).toBeGreaterThan(0);

            pointerUp(from.x, rect.bottom + 10);
        });

        test('falls back to the default threshold', async () => {
            const wrapper = appendWrapper(`
                <div ${ATTRS.SCROLL} style="width:200px;height:60px;overflow:auto;">
                    ${scope('name:scroll-default', '',
                        item('name:card', 'style="height:30px;"', trigger()),
                        '<div style="height:300px;">spacer</div>')}
                </div>
            `);
            const container = wrapper.firstElementChild as HTMLElement;
            const triggerElement = query(wrapper, SELECTORS.TRIGGER);
            const from = centerOf(triggerElement);
            const rect = container.getBoundingClientRect();

            pointerDown(triggerElement, from.x, from.y);

            // the default threshold is 32px, so 40px past the edge is out of reach
            pointerMove(from.x, rect.bottom + 40);
            for (let i = 0; i < 5; i++) await nextFrame();
            expect(container.scrollTop).toBe(0);

            pointerMove(from.x, rect.bottom + 10);
            for (let i = 0; i < 5; i++) await nextFrame();
            expect(container.scrollTop).toBeGreaterThan(0);

            pointerUp(from.x, rect.bottom + 10);
        });

        test('scrolls up past the top edge', async () => {
            const wrapper = appendWrapper(`
                <div ${ATTRS.SCROLL}
                    style="${VARS.SCROLL_THRESHOLD}:30px;${VARS.SCROLL_SPEED}:20px;width:200px;height:60px;overflow:auto;">
                    ${scope('name:scroll-up', '',
                        item('name:card', 'style="height:30px;"', trigger()),
                        '<div style="height:300px;">spacer</div>')}
                </div>
            `);
            const container = wrapper.firstElementChild as HTMLElement;
            const triggerElement = query(wrapper, SELECTORS.TRIGGER);
            const from = centerOf(triggerElement);
            const rect = container.getBoundingClientRect();

            container.scrollTop = 100;
            expect(container.scrollTop).toBe(100);

            pointerDown(triggerElement, from.x, from.y);
            pointerMove(from.x, rect.top - 10);
            for (let i = 0; i < 5; i++) await nextFrame();

            expect(container.scrollTop).toBeLessThan(100);

            pointerUp(from.x, rect.top - 10);
        });

        test('scrolls down past the middle', async () => {
            const wrapper = appendWrapper(`
                <div ${ATTRS.SCROLL}
                    style="${VARS.SCROLL_THRESHOLD}:30px;${VARS.SCROLL_SPEED}:20px;width:200px;height:100px;overflow:auto;">
                    ${scope('name:scroll-middle', '',
                        item('name:card', 'style="height:30px;"', trigger()),
                        '<div style="height:300px;">spacer</div>')}
                </div>
            `);
            const container = wrapper.firstElementChild as HTMLElement;
            const triggerElement = query(wrapper, SELECTORS.TRIGGER);
            const from = centerOf(triggerElement);
            const rect = container.getBoundingClientRect();

            expect(container.scrollTop).toBe(0);
            pointerDown(triggerElement, from.x, from.y);
            pointerMove(from.x, rect.top + 80);
            for (let i = 0; i < 5; i++) await nextFrame();

            expect(container.scrollTop).toBeGreaterThan(0);

            pointerUp(from.x, rect.top + 80);
        });
    });

    describe('Drag threshold', () => {
        test('delays the drag start', async () => {
            const wrapper = appendWrapper(scope('name:threshold', '',
                item('name:card', 'style="height:30px;"',
                    trigger('', `style="${VARS.THRESHOLD}:20px"`))));
            const onDragFn = vi.fn();
            const off = onDrag(onDragFn);
            const triggerElement = query(wrapper, SELECTORS.TRIGGER);
            const { x, y } = centerOf(triggerElement);

            pointerDown(triggerElement, x, y);
            pointerMove(x + 10, y);
            await nextFrame();
            expect(onDragFn).not.toHaveBeenCalled();

            pointerMove(x + 30, y);
            await nextFrame();
            expect(onDragFn).toHaveBeenCalled();

            pointerUp(x + 30, y);
            off();
        });

        test('falls back for a non-px unit', async () => {
            const wrapper = appendWrapper(scope('name:threshold-unit', '',
                item('name:card', 'style="height:30px;"',
                    trigger('', `style="${VARS.THRESHOLD}:0.25rem"`))));
            const onDragFn = vi.fn();
            const off = onDrag(onDragFn);
            const triggerElement = query(wrapper, SELECTORS.TRIGGER);
            const { x, y } = centerOf(triggerElement);

            pointerDown(triggerElement, x, y);
            // `rem` is not a px value, so the default 4px threshold applies
            pointerMove(x + 10, y);
            await nextFrame();
            expect(onDragFn).toHaveBeenCalled();

            pointerUp(x + 10, y);
            off();
        });
    });

    describe('Event listeners', () => {
        const handler = (subscribe: (fn: () => void) => () => void) => {
            const wrapper = appendWrapper(scope('name:events', 'style="width:300px;"',
                item('name:card', 'style="height:30px;"', trigger()),
                target('', 'style="height:30px;"', 'T1'),
                target('', 'style="height:30px;"', 'T2')));
            const fn = vi.fn();
            const unsubscribe = subscribe(fn);
            expect(typeof unsubscribe).toBe('function');

            dragToTarget(query(wrapper, SELECTORS.TRIGGER), targets(wrapper)[0]);
            expect(fn).toHaveBeenCalledTimes(1);

            unsubscribe();
            dragToTarget(query(wrapper, SELECTORS.TRIGGER), targets(wrapper)[1]);
            expect(fn).toHaveBeenCalledTimes(1);
        };

        test('onDrag', () => handler(onDrag));
        test('onDrop', () => handler(onDrop));
        test('onDragStart', () => handler(onDragStart));
        test('onDragEnd', () => handler(onDragEnd));
        test('onDragEnter', () => handler(onDragEnter));
        test('onDragLeave', () => handler(onDragLeave));

        test('every phase travels through one event', () => {
            const wrapper = appendWrapper(scope('name:unified', 'style="width:300px;"',
                item('name:card', 'style="height:30px;"', trigger()),
                target('', 'style="height:30px;"')));
            const names: string[] = [];
            const types: string[] = [];
            const native = (event: globalThis.Event) => {
                names.push(event.type);
                types.push((event as CustomEvent).detail.type);
            };
            document.addEventListener(EVENT, native);

            dragToTarget(query(wrapper, SELECTORS.TRIGGER), query(wrapper, SELECTORS.TARGET));

            document.removeEventListener(EVENT, native);
            expect(new Set(names)).toEqual(new Set([EVENT]));
            expect(types).toContain(PHASES.DRAG_START);
            expect(types).toContain(PHASES.DRAG);
            expect(types).toContain(PHASES.DROP);
            expect(types).toContain(PHASES.DRAG_END);
        });

        test('filters by detail.type', () => {
            const wrapper = appendWrapper(scope('name:filter', 'style="width:300px;"',
                item('name:card', 'style="height:30px;"', trigger()),
                target('', 'style="height:30px;"')));
            const seen: string[] = [];
            const off = onDrop(event => seen.push(event.detail.type));

            dragToTarget(query(wrapper, SELECTORS.TRIGGER), query(wrapper, SELECTORS.TARGET));

            off();
            expect(seen).toEqual([PHASES.DROP]);
        });

        test('ref narrows the subscription', () => {
            const wrapper = appendWrapper(scope('name:ref', 'style="width:300px;"',
                item('name:card', 'style="height:30px;"', trigger()),
                target('', 'style="height:30px;"')));
            const inside = vi.fn();
            const outside = vi.fn();
            const offInside = onDrop(inside, query(wrapper, SELECTORS.SCOPE));
            const offOutside = onDrop(outside, document.createElement('div'));

            dragToTarget(query(wrapper, SELECTORS.TRIGGER), query(wrapper, SELECTORS.TARGET));

            offInside();
            offOutside();
            expect(inside).toHaveBeenCalledTimes(1);
            expect(outside).not.toHaveBeenCalled();
        });
    });

    describe('Drag behavior', () => {
        test('drags and drops', () => {
            const wrapper = appendWrapper(scope('name:board', 'style="width:300px;"',
                item('name:card', 'style="height:30px;"', trigger()),
                target('', 'style="height:30px;"')));
            const onDragFn = vi.fn();
            const onDragEndFn = vi.fn();
            const offDrag = onDrag(onDragFn);
            const offEnd = onDragEnd(onDragEndFn);

            const triggerElement = query(wrapper, SELECTORS.TRIGGER);
            const targetElement = query(wrapper, SELECTORS.TARGET);
            const from = centerOf(triggerElement);
            const to = centerOf(targetElement);

            pointerMove(to.x, to.y);
            pointerUp(to.x, to.y);
            expect(onDragFn).not.toHaveBeenCalled();
            expect(onDragEndFn).not.toHaveBeenCalled();

            pointerDown(triggerElement, from.x, from.y);
            pointerMove(to.x, to.y);
            pointerUp(to.x, to.y);

            expect(onDragFn.mock.calls.length).toBeGreaterThan(0);
            expect(onDragEndFn).toHaveBeenCalledTimes(1);

            const dragCalls = onDragFn.mock.calls.length;
            pointerMove(to.x, to.y);
            pointerUp(to.x, to.y);
            expect(onDragFn.mock.calls.length).toBe(dragCalls);

            offDrag();
            offEnd();
        });

        test('axis:x constrains the clone', async () => {
            const wrapper = appendWrapper(scope('name:axis-x', 'style="width:200px;height:100px;"',
                item('name:card', 'style="width:60px;height:30px;"', trigger('axis:x'))));
            const triggerElement = query(wrapper, SELECTORS.TRIGGER);
            const { x, y } = centerOf(triggerElement);

            pointerDown(triggerElement, x, y);
            pointerMove(x + 40, y + 40);
            await nextFrame();

            const clone = query(wrapper, `[${ATTRS.ITEM}][${ATTRS.STATE}="${STATES.ACTIVE}"]`);
            const [tx, ty = 0] = clone.style.translate.split(' ').map(s => parseFloat(s) || 0);
            expect(tx).toBeGreaterThan(0);
            expect(ty).toBe(0);

            pointerUp(x + 40, y + 40);
        });

        test('axis:y constrains the clone', async () => {
            const wrapper = appendWrapper(scope('name:axis-y', 'style="width:200px;height:100px;"',
                item('name:card', 'style="width:60px;height:30px;"', trigger('axis:y'))));
            const triggerElement = query(wrapper, SELECTORS.TRIGGER);
            const { x, y } = centerOf(triggerElement);

            pointerDown(triggerElement, x, y);
            pointerMove(x + 40, y + 40);
            await nextFrame();

            const clone = query(wrapper, `[${ATTRS.ITEM}][${ATTRS.STATE}="${STATES.ACTIVE}"]`);
            const [tx = 0, ty] = clone.style.translate.split(' ').map(s => parseFloat(s) || 0);
            expect(tx).toBe(0);
            expect(ty).toBeGreaterThan(0);

            pointerUp(x + 40, y + 40);
        });

        test('clamps the clone to the scope', async () => {
            const wrapper = appendWrapper(scope('name:clamp', 'style="width:200px;height:100px;"',
                item('name:card', 'style="width:60px;height:30px;"', trigger())));
            const scopeElement = query(wrapper, SELECTORS.SCOPE);
            const card = query(wrapper, SELECTORS.ITEM);
            const triggerElement = query(wrapper, SELECTORS.TRIGGER);
            const scopeRect = scopeElement.getBoundingClientRect();
            const itemRect = card.getBoundingClientRect();
            const { x, y } = centerOf(triggerElement);

            pointerDown(triggerElement, x, y);
            pointerMove(x + 400, y + 400);
            await nextFrame();

            const clone = query(scopeElement, `[${ATTRS.ITEM}][${ATTRS.STATE}="${STATES.ACTIVE}"]`);
            const [tx, ty] = clone.style.translate.split(' ').map(s => parseFloat(s) || 0);
            // the delta is clamped to the gap between the item and the scope edge
            expect(tx).toBeCloseTo(scopeRect.right - itemRect.right, 1);
            expect(ty).toBeCloseTo(scopeRect.bottom - itemRect.bottom, 1);

            const cloneRect = clone.getBoundingClientRect();
            expect(Math.round(cloneRect.right)).toBeLessThanOrEqual(Math.round(scopeRect.right));
            expect(Math.round(cloneRect.bottom)).toBeLessThanOrEqual(Math.round(scopeRect.bottom));

            pointerUp(x + 400, y + 400);
        });

        test('skips clamping for a wide item', async () => {
            const wrapper = appendWrapper(scope('name:wide', 'style="width:100px;height:60px;"',
                item('name:card', 'style="width:200px;height:30px;"', trigger())));
            const scopeElement = query(wrapper, SELECTORS.SCOPE);
            const triggerElement = query(wrapper, SELECTORS.TRIGGER);
            const { x, y } = centerOf(triggerElement);

            pointerDown(triggerElement, x, y);
            pointerMove(x + 50, y);
            await nextFrame();

            const clone = query(scopeElement, `[${ATTRS.ITEM}][${ATTRS.STATE}="${STATES.ACTIVE}"]`);
            expect(parseFloat(clone.style.translate)).toBe(50);

            pointerUp(x + 50, y);
        });

        test('compensates a transformed scope', async () => {
            const wrapper = appendWrapper(scope('name:transform',
                'style="width:200px;height:100px;margin:100px;transform:translateX(50px);"',
                item('name:card', 'style="height:40px;"', trigger())));
            const scopeElement = query(wrapper, SELECTORS.SCOPE);
            const card = query(wrapper, SELECTORS.ITEM);
            const triggerElement = query(wrapper, SELECTORS.TRIGGER);
            const itemRect = card.getBoundingClientRect();
            const { x, y } = centerOf(triggerElement);

            pointerDown(triggerElement, x, y);
            await nextFrame();

            const clone = query(scopeElement, `[${ATTRS.ITEM}][${ATTRS.STATE}="${STATES.ACTIVE}"]`);
            const cloneRect = clone.getBoundingClientRect();
            expect(cloneRect.left).toBeCloseTo(itemRect.left, 1);
            expect(cloneRect.top).toBeCloseTo(itemRect.top, 1);

            pointerUp(x, y);
        });

        test('refreshes the clamp range on scroll', async () => {
            const wrapper = appendWrapper(`
                <div style="height:200px;overflow:auto;">
                    <div style="height:100px;"></div>
                    ${scope('name:scroll', `style="width:200px;height:100px;${VARS.TRANSITION}:0ms linear;"`,
                        item('name:card', 'style="width:60px;height:30px;"', trigger()))}
                    <div style="height:300px;"></div>
                </div>
            `);
            const container = wrapper.firstElementChild as HTMLElement;
            const scopeElement = query(wrapper, SELECTORS.SCOPE);
            const triggerElement = query(wrapper, SELECTORS.TRIGGER);
            const { x, y } = centerOf(triggerElement);

            pointerDown(triggerElement, x, y);
            pointerMove(x + 400, y + 400);
            await nextFrame();

            const clone = query(scopeElement, `[${ATTRS.ITEM}][${ATTRS.STATE}="${STATES.ACTIVE}"]`);
            const before = clone.getBoundingClientRect();
            const scopeBefore = scopeElement.getBoundingClientRect();
            expect(Math.round(before.bottom)).toBeLessThanOrEqual(Math.round(scopeBefore.bottom));

            container.scrollTop = 100;
            container.dispatchEvent(new Event('scroll'));

            const after = clone.getBoundingClientRect();
            const scopeAfter = scopeElement.getBoundingClientRect();
            expect(scopeAfter.top).toBeLessThan(scopeBefore.top);
            expect(Math.round(after.bottom)).toBeLessThanOrEqual(Math.round(scopeAfter.bottom));

            pointerUp(x, y);
        });

        test('Escape cancels the session', async () => {
            const wrapper = appendWrapper(scope('name:escape', 'style="width:200px;"',
                item('name:card', 'style="height:30px;"', trigger()),
                target(`action:${ACTIONS.APPEND}`, 'style="height:30px;"')));
            const card = query(wrapper, SELECTORS.ITEM);
            const targetElement = query(wrapper, SELECTORS.TARGET);
            const onDropFn = vi.fn();
            const onDragEndFn = vi.fn();
            const offDrop = onDrop(onDropFn);
            const offEnd = onDragEnd(onDragEndFn);

            const from = centerOf(query(wrapper, SELECTORS.TRIGGER));
            const to = centerOf(targetElement);

            pointerDown(query(wrapper, SELECTORS.TRIGGER), from.x, from.y);
            pointerMove(to.x, to.y);
            await nextFrame();
            expect(targetElement.getAttribute(ATTRS.STATE)).toBe(STATES.ACTIVE);

            keyDown('Escape');

            expect(card.parentElement).toBe(query(wrapper, SELECTORS.SCOPE));
            expect(card.getAttribute(ATTRS.STATE)).toBeNull();
            expect(onDropFn).not.toHaveBeenCalled();
            expect(onDragEndFn).toHaveBeenCalledTimes(1);
            expect(onDragEndFn.mock.calls[0][0].detail.canceled).toBe(true);
            keyDown('Escape', { repeat: true });
            expect(onDragEndFn).toHaveBeenCalledTimes(1);

            offDrop();
            offEnd();
        });

        test('copies live form state', () => {
            const wrapper = appendWrapper(scope('name:form', 'style="width:200px;"',
                item('name:card', 'style="height:140px;"',
                    trigger(),
                    '<input type="text">',
                    '<input type="checkbox">',
                    '<input type="file">',
                    '<textarea></textarea>',
                    '<select><option>a</option><option>b</option></select>')));
            const input = query<HTMLInputElement>(wrapper, 'input[type="text"]');
            const checkbox = query<HTMLInputElement>(wrapper, 'input[type="checkbox"]');
            const file = query<HTMLInputElement>(wrapper, 'input[type="file"]');
            const textarea = query<HTMLTextAreaElement>(wrapper, 'textarea');
            const select = query<HTMLSelectElement>(wrapper, 'select');

            input.value = 'typed';
            checkbox.checked = true;
            textarea.value = 'multi\nline';
            select.selectedIndex = 1;

            const triggerElement = query(wrapper, SELECTORS.TRIGGER);
            const { x, y } = centerOf(triggerElement);
            pointerDown(triggerElement, x, y);

            const clone = query(wrapper, `[${ATTRS.ITEM}][${ATTRS.STATE}="${STATES.ACTIVE}"]`);
            const cloneInput = query<HTMLInputElement>(clone, 'input[type="text"]');
            const cloneCheckbox = query<HTMLInputElement>(clone, 'input[type="checkbox"]');
            const cloneFile = query<HTMLInputElement>(clone, 'input[type="file"]');
            const cloneTextarea = query<HTMLTextAreaElement>(clone, 'textarea');
            const cloneSelect = query<HTMLSelectElement>(clone, 'select');

            expect(cloneInput.value).toBe('typed');
            expect(cloneCheckbox.checked).toBe(true);
            expect(cloneTextarea.value).toBe('multi\nline');
            expect(cloneSelect.selectedIndex).toBe(1);
            // a file input rejects any assignment to `value`, so it is skipped
            expect(cloneFile.value).toBe('');
            expect(file.value).toBe('');

            // the clone is a copy: the original keeps its own state
            expect(cloneInput).not.toBe(input);
            expect(input.value).toBe('typed');
            expect(checkbox.checked).toBe(true);
            expect(select.selectedIndex).toBe(1);

            pointerUp(x, y);
        });
    });

    describe('Reorder', () => {
        const reorderZone = (): string => scope('name:reorder',
            `${ATTRS.TARGET}="action:${ACTIONS.REORDER};axis:y" style="width:200px;"`,
            item('name:first', 'style="height:30px;background:lightblue;"', trigger()),
            item('name:second', 'style="height:30px;background:lightgreen;"', trigger()),
            item('name:third', 'style="height:30px;background:lightyellow;"', trigger()));

        test('creates an inert clone', () => {
            const wrapper = appendWrapper(scope('name:clone',
                `${ATTRS.TARGET}="action:${ACTIONS.REORDER};axis:y" style="width:200px;"`,
                item('name:first', 'style="height:30px;"', trigger()),
                item('name:second', 'id="card" style="height:30px;"',
                    trigger(), '<span id="nested">nested</span>')));
            const zone = query(wrapper, SELECTORS.SCOPE);
            const card = items(wrapper)[1];
            const triggerElement = triggers(wrapper)[1];
            const { x, y } = centerOf(triggerElement);
            const before = zone.children.length;

            pointerDown(triggerElement, x, y);

            expect(card.getAttribute(ATTRS.STATE)).toBe(STATES.PASSIVE);
            const clone = query(zone, `[${ATTRS.ITEM}][${ATTRS.STATE}="${STATES.ACTIVE}"]`);
            expect(clone.parentElement).toBe(zone);
            expect(clone.style.position).toBe('fixed');
            expect(clone.getAttribute('aria-hidden')).toBe('true');
            expect(clone.inert).toBe(true);
            // a duplicated id would break `getElementById()` for the original
            expect(clone.hasAttribute('id')).toBe(false);
            expect(clone.querySelector('#nested')).toBeNull();
            expect(zone.children.length).toBe(before + 1);
            expect(card.style.pointerEvents).toBe('none');
            expect(itemIndex(zone, card)).toBe(1);

            pointerUp(x, y);

            expect(card.getAttribute(ATTRS.STATE)).toBeNull();
            expect(zone.contains(clone)).toBe(false);
            expect(zone.children.length).toBe(before);
            expect(card.style.pointerEvents).toBe('');
        });

        test('marks the zone active right away', async () => {
            const wrapper = appendWrapper(reorderZone());
            const zone = query(wrapper, SELECTORS.SCOPE);
            const triggerElement = triggers(wrapper)[1];
            const { x, y } = centerOf(triggerElement);
            const onDragEnterFn = vi.fn();
            const off = onDragEnter(onDragEnterFn);

            pointerDown(triggerElement, x, y);

            // the pointer is already over the target: no `passive` flash
            expect(zone.getAttribute(ATTRS.STATE)).toBe(STATES.ACTIVE);
            // the drag has not started yet, so the target is not entered
            expect(onDragEnterFn).not.toHaveBeenCalled();

            pointerMove(x + 10, y + 10);
            await nextFrame();
            expect(zone.getAttribute(ATTRS.STATE)).toBe(STATES.ACTIVE);
            expect(onDragEnterFn).toHaveBeenCalledTimes(1);

            pointerUp(x + 10, y + 10);
            expect(zone.hasAttribute(ATTRS.STATE)).toBe(false);
            off();
        });

        test('ignores a non-left button', () => {
            const wrapper = appendWrapper(reorderZone());
            const zone = query(wrapper, SELECTORS.SCOPE);
            const card = items(wrapper)[1];
            const triggerElement = triggers(wrapper)[1];
            const { x, y } = centerOf(triggerElement);

            pointerDown(triggerElement, x, y, { button: 2 });

            expect(card.getAttribute(ATTRS.STATE)).toBeNull();
            expect(queryAll(zone, `[${ATTRS.ITEM}][${ATTRS.STATE}="${STATES.ACTIVE}"]`)).toHaveLength(0);

            pointerUp(x, y);
        });

        test('moves the original past the neighbour', async () => {
            const wrapper = appendWrapper(reorderZone());
            const zone = query(wrapper, SELECTORS.SCOPE);
            const [first, second, third] = items(wrapper);
            const onDropFn = vi.fn();
            const off = onDrop(onDropFn);

            expect(itemOrder(zone)).toEqual([first, second, third]);

            const from = centerOf(triggers(wrapper)[1]);
            const to = centerOf(triggers(wrapper)[2]);

            pointerDown(triggers(wrapper)[1], from.x, from.y);
            pointerMove(to.x, to.y + 1);
            await nextFrame();
            expect(itemIndex(zone, second)).toBe(2);
            pointerUp(to.x, to.y + 1);

            expect(itemOrder(zone)).toEqual([first, third, second]);
            expect(onDropFn).toHaveBeenCalledTimes(1);
            const detail = onDropFn.mock.calls[0][0].detail;
            expect(detail.action).toBe(ACTIONS.REORDER);
            expect(detail.from.index).toBe(1);
            expect(detail.to?.index).toBe(2);
            off();
        });

        test('swaps by the clone centre', async () => {
            const wrapper = appendWrapper(scope('name:centre',
                `${ATTRS.TARGET}="action:${ACTIONS.REORDER};axis:y" style="width:200px;"`,
                item('name:tall', 'style="height:100px;background:lightblue;"', trigger()),
                item('name:short', 'style="height:30px;background:lightgreen;"', trigger())));
            const zone = query(wrapper, SELECTORS.SCOPE);
            const [tall, short] = items(wrapper);

            const tallRect = tall.getBoundingClientRect();
            const shortRect = short.getBoundingClientRect();
            const shortCenter = shortRect.top + shortRect.height / 2;

            const grabY = tallRect.top + 5;
            const grabX = tallRect.left + tallRect.width / 2;

            pointerDown(triggers(wrapper)[0], grabX, grabY);

            const pointerY = shortCenter + 1 - (tallRect.height / 2 - 5);
            expect(pointerY).toBeLessThan(shortCenter);

            pointerMove(grabX, pointerY);
            await nextFrame();
            pointerUp(grabX, pointerY);

            expect(itemOrder(zone)).toEqual([short, tall]);
        });

        test('moves the item into another zone', async () => {
            const wrapper = appendWrapper(scope('name:move-zone', 'style="display:flex;gap:20px;"',
                target(`action:${ACTIONS.REORDER};axis:y;name:col`, 'style="width:100px;"',
                    item('name:card', 'style="height:30px;background:lightblue;"', trigger('target:col'))),
                target(`action:${ACTIONS.REORDER};axis:y;name:col`,
                    'style="width:100px;min-height:100px;background:#eee;"')));
            const card = query(wrapper, SELECTORS.ITEM);
            const triggerElement = query(wrapper, SELECTORS.TRIGGER);
            const destination = targets(wrapper)[1];
            const from = centerOf(triggerElement);
            const to = centerOf(destination);

            pointerDown(triggerElement, from.x, from.y);
            pointerMove(to.x, to.y);
            await nextFrame();
            pointerUp(to.x, to.y);

            expect(card.parentElement).toBe(destination);
        });

        test('axis=x moves horizontally', () => {
            const wrapper = appendWrapper(scope('name:row',
                `${ATTRS.TARGET}="action:${ACTIONS.REORDER};axis:x" style="width:200px;white-space:nowrap;"`,
                item('name:left', 'style="width:80px;height:30px;display:inline-block;background:lightblue;"',
                    trigger('axis:x')),
                item('name:right', 'style="width:80px;height:30px;display:inline-block;background:lightgreen;"',
                    trigger())));
            const zone = query(wrapper, SELECTORS.SCOPE);
            const [left, right] = items(wrapper);
            const from = centerOf(triggers(wrapper)[0]);
            const to = centerOf(triggers(wrapper)[1]);

            pointerDown(triggers(wrapper)[0], from.x, from.y);
            pointerMove(to.x + 1, to.y);
            pointerUp(to.x + 1, to.y);

            expect(itemOrder(zone)).toEqual([right, left]);
        });

        test('handles block margins', async () => {
            const wrapper = appendWrapper(scope('name:margins',
                `${ATTRS.TARGET}="action:${ACTIONS.REORDER};axis:y" style="width:200px;padding:40px 0;"`,
                item('name:first', 'style="height:30px;margin-bottom:10px;background:lightblue;"', trigger()),
                item('name:second', 'style="height:30px;margin-bottom:10px;background:lightgreen;"', trigger()),
                item('name:third', 'style="height:30px;margin-bottom:10px;background:lightyellow;"', trigger())));
            const zone = query(wrapper, SELECTORS.SCOPE);
            const [first, second, third] = items(wrapper);
            const from = centerOf(triggers(wrapper)[0]);
            const to = centerOf(triggers(wrapper)[1]);

            pointerDown(triggers(wrapper)[0], from.x, from.y);
            pointerMove(to.x, to.y + 1);
            await nextFrame();
            expect(itemIndex(zone, first)).toBe(1);
            pointerUp(to.x, to.y + 1);

            expect(itemOrder(zone)).toEqual([second, first, third]);
        });

        test('handles a flex row-gap', async () => {
            const wrapper = appendWrapper(scope('name:gap',
                `${ATTRS.TARGET}="action:${ACTIONS.REORDER};axis:y" style="width:200px;padding:40px 0;display:flex;flex-direction:column;row-gap:12px;"`,
                item('name:first', 'style="height:30px;background:lightblue;"', trigger()),
                item('name:second', 'style="height:30px;background:lightgreen;"', trigger()),
                item('name:third', 'style="height:30px;background:lightyellow;"', trigger())));
            const zone = query(wrapper, SELECTORS.SCOPE);
            const [first, second, third] = items(wrapper);
            const from = centerOf(triggers(wrapper)[0]);
            const to = centerOf(triggers(wrapper)[1]);

            pointerDown(triggers(wrapper)[0], from.x, from.y);
            pointerMove(to.x, to.y + 1);
            await nextFrame();
            expect(itemIndex(zone, first)).toBe(1);
            pointerUp(to.x, to.y + 1);

            expect(itemOrder(zone)).toEqual([second, first, third]);
        });

        test('survives a childList mutation', async () => {
            const wrapper = appendWrapper(reorderZone());
            const zone = query(wrapper, SELECTORS.SCOPE);
            const [first, second, third] = items(wrapper);
            const from = centerOf(triggers(wrapper)[0]);
            const to = centerOf(triggers(wrapper)[1]);

            pointerDown(triggers(wrapper)[0], from.x, from.y);
            pointerMove(to.x, to.y + 1);
            await nextFrame();
            expect(itemIndex(zone, first)).toBe(1);

            const extra = document.createElement('div');
            extra.setAttribute(ATTRS.ITEM, 'name:extra');
            extra.style.height = '30px';
            zone.appendChild(extra);
            await new Promise(r => setTimeout(r, 0));

            pointerMove(to.x, to.y + 1);
            await nextFrame();
            expect(itemIndex(zone, first)).toBe(1);

            pointerUp(to.x, to.y + 1);
            expect(itemOrder(zone)).toEqual([second, first, third, extra]);
        });

        test('restores the order on an outside release', async () => {
            const wrapper = appendWrapper(reorderZone());
            const zone = query(wrapper, SELECTORS.SCOPE);
            const [first, second, third] = items(wrapper);
            const from = centerOf(triggers(wrapper)[0]);
            const to = centerOf(triggers(wrapper)[1]);

            pointerDown(triggers(wrapper)[0], from.x, from.y);
            pointerMove(to.x, to.y + 1);
            await nextFrame();
            expect(itemIndex(zone, first)).toBe(1);

            const rect = zone.getBoundingClientRect();
            pointerMove(to.x, rect.bottom + 40);
            pointerUp(to.x, rect.bottom + 40);

            expect(itemOrder(zone)).toEqual([first, second, third]);
        });

        test('pointercancel restores the order', async () => {
            const wrapper = appendWrapper(reorderZone());
            const zone = query(wrapper, SELECTORS.SCOPE);
            const [first, second, third] = items(wrapper);
            const onDropFn = vi.fn();
            const onDragEndFn = vi.fn();
            const offDrop = onDrop(onDropFn);
            const offEnd = onDragEnd(onDragEndFn);

            const from = centerOf(triggers(wrapper)[0]);
            const to = centerOf(triggers(wrapper)[1]);

            pointerDown(triggers(wrapper)[0], from.x, from.y);
            pointerMove(to.x, to.y + 1);
            await nextFrame();
            expect(itemIndex(zone, first)).toBe(1);

            pointerCancel();

            expect(itemOrder(zone)).toEqual([first, second, third]);
            expect(first.getAttribute(ATTRS.STATE)).toBeNull();
            expect(first.style.pointerEvents).toBe('');
            expect(onDropFn).not.toHaveBeenCalled();
            expect(onDragEndFn).toHaveBeenCalledTimes(1);
            expect(onDragEndFn.mock.calls[0][0].detail.canceled).toBe(true);

            offDrop();
            offEnd();
        });

        test('cancel clears the target highlight', async () => {
            const wrapper = appendWrapper(scope('name:cancel', 'style="width:300px;"',
                item('name:card', 'style="height:30px;"', trigger()),
                target(`action:${ACTIONS.APPEND}`, 'style="height:40px;background:#ddd;"')));
            const card = query(wrapper, SELECTORS.ITEM);
            const targetElement = query(wrapper, SELECTORS.TARGET);
            const onDragLeaveFn = vi.fn();
            const onDragEndFn = vi.fn();
            const offLeave = onDragLeave(onDragLeaveFn, targetElement);
            const offEnd = onDragEnd(onDragEndFn);

            const from = centerOf(query(wrapper, SELECTORS.TRIGGER));
            const to = centerOf(targetElement);

            pointerDown(query(wrapper, SELECTORS.TRIGGER), from.x, from.y);
            pointerMove(to.x, to.y);
            await nextFrame();
            expect(targetElement.getAttribute(ATTRS.STATE)).toBe(STATES.ACTIVE);

            pointerCancel();

            expect(targetElement.getAttribute(ATTRS.STATE)).toBeNull();
            expect(onDragLeaveFn).toHaveBeenCalledTimes(1);
            expect(onDragEndFn.mock.calls[0][0].detail.canceled).toBe(true);
            expect(card.parentElement).not.toBe(targetElement);

            offLeave();
            offEnd();
        });

        test('losePointerCapture on the trigger does not cancel', async () => {
            const wrapper = appendWrapper(reorderZone());
            const zone = query(wrapper, SELECTORS.SCOPE);
            const [first, second, third] = items(wrapper);
            const onDragEndFn = vi.fn();
            const offEnd = onDragEnd(onDragEndFn);

            const from = centerOf(triggers(wrapper)[0]);
            const to = centerOf(triggers(wrapper)[1]);

            pointerDown(triggers(wrapper)[0], from.x, from.y);
            pointerMove(to.x, to.y + 1);
            await nextFrame();
            expect(itemIndex(zone, first)).toBe(1);

            // a touch pointer is implicitly captured by the trigger,
            // so moving capture to the body releases it there
            loseCaptureOn(triggers(wrapper)[0]);
            await nextFrame();

            expect(onDragEndFn).not.toHaveBeenCalled();
            expect(itemIndex(zone, first)).toBe(1);

            pointerUp(to.x, to.y + 1);
            expect(itemOrder(zone)).toEqual([second, first, third]);
            expect(onDragEndFn).toHaveBeenCalledTimes(1);
            expect(onDragEndFn.mock.calls[0][0].detail.canceled).toBe(false);

            offEnd();
        });

        test('losePointerCapture cancels', async () => {
            const wrapper = appendWrapper(reorderZone());
            const zone = query(wrapper, SELECTORS.SCOPE);
            const [first, second, third] = items(wrapper);
            const onDropFn = vi.fn();
            const onDragEndFn = vi.fn();
            const offDrop = onDrop(onDropFn);
            const offEnd = onDragEnd(onDragEndFn);

            const from = centerOf(triggers(wrapper)[0]);
            const to = centerOf(triggers(wrapper)[1]);

            pointerDown(triggers(wrapper)[0], from.x, from.y);
            pointerMove(to.x, to.y + 1);
            await nextFrame();
            expect(itemIndex(zone, first)).toBe(1);

            losePointerCapture();

            expect(itemOrder(zone)).toEqual([first, second, third]);
            expect(onDropFn).not.toHaveBeenCalled();
            expect(onDragEndFn.mock.calls[0][0].detail.canceled).toBe(true);

            offDrop();
            offEnd();
        });
    });

    describe('Touch', () => {
        test('locks touch-action on the trigger for the gesture', () => {
            const wrapper = appendWrapper(scope('name:touch-action', 'style="width:300px;"',
                item('name:card', 'style="height:30px;"', trigger())));
            const triggerElement = query(wrapper, SELECTORS.TRIGGER);
            const { x, y } = centerOf(triggerElement);

            pointerDown(triggerElement, x, y);
            expect(triggerElement.style.touchAction).toBe('none');

            pointerUp(x, y);
            expect(triggerElement.style.touchAction).toBe('');
        });

        test('a touch drag survives the implicit capture handoff', async () => {
            const wrapper = appendWrapper(scope('name:touch', 'style="width:300px;"',
                item('name:card', 'style="height:30px;"', trigger()),
                target(`action:${ACTIONS.APPEND}`, 'style="height:40px;background:#ddd;"')));
            const card = query(wrapper, SELECTORS.ITEM);
            const triggerElement = query(wrapper, SELECTORS.TRIGGER);
            const targetElement = query(wrapper, SELECTORS.TARGET);
            const onDropFn = vi.fn();
            const onDragEndFn = vi.fn();
            const offDrop = onDrop(onDropFn);
            const offEnd = onDragEnd(onDragEndFn);

            const from = centerOf(triggerElement);
            const to = centerOf(targetElement);

            touch('pointerdown', triggerElement, from.x, from.y);
            touch('pointermove', document.body, to.x, to.y);
            await nextFrame();
            expect(targetElement.getAttribute(ATTRS.STATE)).toBe(STATES.ACTIVE);

            // the browser releases the implicit capture from the trigger
            // as soon as the body takes it over
            loseCaptureOn(triggerElement);
            await nextFrame();
            expect(onDragEndFn).not.toHaveBeenCalled();
            expect(targetElement.getAttribute(ATTRS.STATE)).toBe(STATES.ACTIVE);

            touch('pointerup', document.body, to.x, to.y);

            expect(card.parentElement).toBe(targetElement);
            expect(onDropFn).toHaveBeenCalledTimes(1);
            expect(onDragEndFn).toHaveBeenCalledTimes(1);
            expect(onDragEndFn.mock.calls[0][0].detail.canceled).toBe(false);

            offDrop();
            offEnd();
        });

        test('a touch drag reorders', async () => {
            const wrapper = appendWrapper(scope('name:touch-reorder',
                `${ATTRS.TARGET}="action:${ACTIONS.REORDER};axis:y" style="width:200px;"`,
                item('name:first', 'style="height:30px;"', trigger()),
                item('name:second', 'style="height:30px;"', trigger())));
            const zone = query(wrapper, SELECTORS.SCOPE);
            const [first, second] = items(wrapper);
            const from = centerOf(triggers(wrapper)[0]);
            const to = centerOf(triggers(wrapper)[1]);

            touch('pointerdown', triggers(wrapper)[0], from.x, from.y);
            touch('pointermove', document.body, to.x, to.y + 1);
            await nextFrame();
            loseCaptureOn(triggers(wrapper)[0]);
            await nextFrame();
            touch('pointerup', document.body, to.x, to.y + 1);

            expect(itemOrder(zone)).toEqual([second, first]);
        });
    });

    describe('Transfer', () => {
        test('append', () => {
            const wrapper = appendWrapper(scope('name:transfer', 'style="width:400px;"',
                item('name:card', 'style="width:70px;height:30px;display:inline-block;"', trigger()),
                target(`action:${ACTIONS.APPEND}`, 'style="width:60px;height:30px;display:inline-block;background:#ddd;"', 'T1'),
                target(`action:${ACTIONS.APPEND}`, 'style="width:60px;height:30px;display:inline-block;background:#eee;"', 'T2')));
            const card = query(wrapper, SELECTORS.ITEM);
            const triggerElement = query(wrapper, SELECTORS.TRIGGER);
            const [first, second] = targets(wrapper);
            const onDropFn = vi.fn();
            const off = onDrop(onDropFn);

            dragToTarget(triggerElement, first);

            expect(card.parentElement).toBe(first);
            expect(first.lastElementChild).toBe(card);
            expect(onDropFn).toHaveBeenCalledTimes(1);
            expect(onDropFn.mock.calls[0][0].detail.action).toBe(ACTIONS.APPEND);

            dragToTarget(triggerElement, second);

            expect(card.parentElement).toBe(second);
            expect(second.lastElementChild).toBe(card);
            off();
        });

        test('prepend', () => {
            const wrapper = appendWrapper(scope('name:prepend', 'style="width:400px;"',
                item('name:card', 'style="width:70px;height:30px;display:inline-block;"', trigger()),
                target(`action:${ACTIONS.PREPEND}`, 'style="width:60px;height:30px;display:inline-block;background:#ddd;"',
                    '<span>X</span>')));
            const card = query(wrapper, SELECTORS.ITEM);
            const targetElement = query(wrapper, SELECTORS.TARGET);

            dragToTarget(query(wrapper, SELECTORS.TRIGGER), targetElement);

            expect(card.parentElement).toBe(targetElement);
            expect(targetElement.firstElementChild).toBe(card);
        });

        test('remove', () => {
            const wrapper = appendWrapper(scope('name:remove', 'style="width:400px;"',
                item('name:card', 'style="width:70px;height:30px;display:inline-block;"', trigger()),
                target(`action:${ACTIONS.REMOVE}`, 'style="width:60px;height:30px;display:inline-block;background:red;"', 'R')));
            const card = query(wrapper, SELECTORS.ITEM);
            const onDropFn = vi.fn();
            const off = onDrop(onDropFn);

            dragToTarget(query(wrapper, SELECTORS.TRIGGER), query(wrapper, SELECTORS.TARGET));

            expect(document.contains(card)).toBe(false);
            expect(onDropFn.mock.calls[0][0].detail.action).toBe(ACTIONS.REMOVE);
            off();
        });

        test('cross-scope with scope:*', () => {
            const wrapper = appendWrapper(`
                ${scope('name:source', 'style="width:200px;height:60px;"',
                    item('name:card', 'style="width:100%;height:30px;"', trigger('scope:*')))}
                ${scope('name:destination', 'style="width:200px;height:60px;margin-top:20px;"',
                    target(`action:${ACTIONS.APPEND}`, 'style="width:100%;height:40px;background:#ddd;"', 'Drop here'))}
            `);
            const card = query(wrapper, SELECTORS.ITEM);
            const triggerElement = query(wrapper, SELECTORS.TRIGGER);
            const dropZone = query(wrapper, SELECTORS.TARGET);

            expect(getScope(triggerElement)).toBe(document.body);

            dragToTarget(triggerElement, dropZone);

            expect(card.parentElement).toBe(dropZone);
            expect(dropZone.lastElementChild).toBe(card);
        });

        test('keep reports the real index', () => {
            const wrapper = appendWrapper(scope('name:keep', 'style="width:300px;"',
                target(`action:${ACTIONS.KEEP}`, 'style="height:30px;"', 'K'),
                item('name:card', 'style="height:30px;"', trigger())));
            const scopeElement = query(wrapper, SELECTORS.SCOPE);
            const onDropFn = vi.fn();
            const off = onDrop(onDropFn);

            dragToTarget(query(wrapper, SELECTORS.TRIGGER), query(wrapper, SELECTORS.TARGET));

            const detail = onDropFn.mock.calls[0][0].detail;
            expect(detail.action).toBe(ACTIONS.KEEP);
            expect(detail.to.container).toBe(scopeElement);
            expect(detail.to.index).toBe(1);
            off();
        });

        test('drop detail carries action, from and to', () => {
            const wrapper = appendWrapper(scope('name:detail', 'style="width:300px;"',
                item('name:card', 'style="height:30px;"', trigger()),
                target(`action:${ACTIONS.APPEND}`, 'style="height:30px;"')));
            const scopeElement = query(wrapper, SELECTORS.SCOPE);
            const card = query(wrapper, SELECTORS.ITEM);
            const targetElement = query(wrapper, SELECTORS.TARGET);
            const onDropFn = vi.fn();
            const off = onDrop(onDropFn);

            dragToTarget(query(wrapper, SELECTORS.TRIGGER), targetElement);

            const detail = onDropFn.mock.calls[0][0].detail;
            expect(detail.type).toBe(PHASES.DROP);
            expect(detail.action).toBe(ACTIONS.APPEND);
            expect(detail.item).toBe(card);
            expect(detail.target).toBe(targetElement);
            expect(detail.from.container).toBe(scopeElement);
            expect(detail.from.index).toBe(0);
            expect(detail.to?.container).toBe(targetElement);
            expect(detail.clone).toBeInstanceOf(HTMLElement);
            off();
        });

        test('degrades a detached target into a cancel', async () => {
            const wrapper = appendWrapper(scope('name:detached', 'style="width:300px;"',
                item('name:card', 'style="height:30px;"', trigger()),
                target(`action:${ACTIONS.APPEND}`, 'style="height:30px;"')));
            const scopeElement = query(wrapper, SELECTORS.SCOPE);
            const card = query(wrapper, SELECTORS.ITEM);
            const targetElement = query(wrapper, SELECTORS.TARGET);
            const triggerElement = query(wrapper, SELECTORS.TRIGGER);
            const onDropFn = vi.fn();
            const onDragEndFn = vi.fn();
            const offDrop = onDrop(onDropFn);
            const offEnd = onDragEnd(onDragEndFn);
            const offLeave = onDragLeave(() => targetElement.remove());

            const from = centerOf(triggerElement);
            const to = centerOf(targetElement);
            pointerDown(triggerElement, from.x, from.y);
            pointerMove(to.x, to.y);
            await nextFrame();
            expect(targetElement.isConnected).toBe(true);

            pointerUp(to.x, to.y);

            expect(targetElement.isConnected).toBe(false);
            expect(card.isConnected).toBe(true);
            expect(card.parentElement).toBe(scopeElement);
            expect(onDropFn).not.toHaveBeenCalled();
            expect(onDragEndFn.mock.calls[0][0].detail.canceled).toBe(true);

            offLeave();
            offDrop();
            offEnd();
        });

        test('restores the item into a detached parent', async () => {
            const wrapper = appendWrapper(scope('name:orphan', 'style="display:flex;gap:20px;"',
                target(`action:${ACTIONS.REORDER};axis:y;name:col`, 'style="width:100px;"',
                    item('name:card', 'style="height:30px;"', trigger('target:col'))),
                target(`action:${ACTIONS.REORDER};axis:y;name:col`, 'style="width:100px;min-height:100px;"')));
            const [origin, destination] = targets(wrapper);
            const card = query(wrapper, SELECTORS.ITEM);
            const triggerElement = query(wrapper, SELECTORS.TRIGGER);
            const from = centerOf(triggerElement);
            const to = centerOf(destination);

            pointerDown(triggerElement, from.x, from.y);
            pointerMove(to.x, to.y);
            await nextFrame();
            expect(card.parentElement).toBe(destination);

            origin.remove();
            expect(origin.isConnected).toBe(false);

            pointerCancel();

            // the item follows its container instead of staying in a foreign zone
            expect(card.parentElement).toBe(origin);
            expect(card.isConnected).toBe(false);
        });
    });

    describe('Lifecycle', () => {
        test('sleep() detaches listeners', () => {
            const wrapper = appendWrapper(scope('name:sleep', 'style="width:200px;"',
                item('name:card', 'style="height:30px;"', trigger())));
            const card = query(wrapper, SELECTORS.ITEM);
            const triggerElement = query(wrapper, SELECTORS.TRIGGER);
            const { x, y } = centerOf(triggerElement);
            const onDragStartFn = vi.fn();
            const off = onDragStart(onDragStartFn);

            sleep();
            expect(isSleeping()).toBe(true);
            pointerDown(triggerElement, x, y);
            expect(card.hasAttribute(ATTRS.STATE)).toBe(false);
            pointerMove(x + 10, y + 10);
            pointerUp(x + 10, y + 10);
            expect(onDragStartFn).not.toHaveBeenCalled();

            off();
            wakeup();
            expect(isSleeping()).toBe(false);
        });

        test('wakeup() re-attaches listeners', () => {
            const wrapper = appendWrapper(scope('name:wakeup', 'style="width:200px;"',
                item('name:card', 'style="height:30px;"', trigger())));
            const card = query(wrapper, SELECTORS.ITEM);
            const triggerElement = query(wrapper, SELECTORS.TRIGGER);
            const { x, y } = centerOf(triggerElement);
            const onDragStartFn = vi.fn();
            const off = onDragStart(onDragStartFn);

            sleep();
            wakeup();
            pointerDown(triggerElement, x, y);
            expect(card.getAttribute(ATTRS.STATE)).toBe(STATES.PASSIVE);
            pointerMove(x + 10, y + 10);
            pointerUp(x + 10, y + 10);
            expect(onDragStartFn).toHaveBeenCalledTimes(1);

            off();
        });

        test('sleep() and wakeup() are idempotent', () => {
            sleep();
            sleep();
            expect(isSleeping()).toBe(true);

            wakeup();
            wakeup();
            expect(isSleeping()).toBe(false);
        });

        test('sleep() cancels the session', async () => {
            const wrapper = appendWrapper(scope('name:cancel-sleep', 'style="width:200px;"',
                item('name:card', 'style="height:30px;"', trigger())));
            const card = query(wrapper, SELECTORS.ITEM);
            const triggerElement = query(wrapper, SELECTORS.TRIGGER);
            const { x, y } = centerOf(triggerElement);
            const onDragEndFn = vi.fn();
            const off = onDragEnd(onDragEndFn);

            pointerDown(triggerElement, x, y);
            pointerMove(x + 10, y + 10);
            await nextFrame();
            expect(card.getAttribute(ATTRS.STATE)).toBe(STATES.PASSIVE);
            expect(document.querySelector(`[${ATTRS.STATE}="${STATES.ACTIVE}"]`)).not.toBeNull();

            sleep();
            expect(card.hasAttribute(ATTRS.STATE)).toBe(false);
            expect(document.querySelector(`[${ATTRS.STATE}="${STATES.ACTIVE}"]`)).toBeNull();
            expect(onDragEndFn).toHaveBeenCalledTimes(1);
            expect(onDragEndFn.mock.calls[0][0].detail.canceled).toBe(true);

            off();
            wakeup();
        });

        test('the scope is active only inside its bounds', async () => {
            const wrapper = appendWrapper(scope('name:bounds', 'style="width:200px;height:100px;"',
                item('name:card', 'style="height:30px;"', trigger())));
            const scopeElement = query(wrapper, SELECTORS.SCOPE);
            const triggerElement = query(wrapper, SELECTORS.TRIGGER);
            const { x, y } = centerOf(triggerElement);

            pointerDown(triggerElement, x, y);
            pointerMove(x + 10, y + 10);
            await nextFrame();
            expect(scopeElement.getAttribute(ATTRS.STATE)).toBe(STATES.ACTIVE);

            pointerMove(x + 5000, y + 5000);
            await nextFrame();
            expect(scopeElement.getAttribute(ATTRS.STATE)).toBe(STATES.PASSIVE);

            pointerMove(x + 10, y + 10);
            await nextFrame();
            expect(scopeElement.getAttribute(ATTRS.STATE)).toBe(STATES.ACTIVE);

            pointerUp(x + 10, y + 10);
            expect(scopeElement.hasAttribute(ATTRS.STATE)).toBe(false);
        });

        test('wakeup() defers until DOMContentLoaded', async () => {
            sleep();
            const readyState = vi.spyOn(Document.prototype, 'readyState', 'get').mockReturnValue('loading');
            wakeup();

            const onDragStartFn = vi.fn();
            const off = onDragStart(onDragStartFn);

            const wrapper = appendWrapper(scope('', 'style="width:100px;"',
                item('name:card', 'style="height:30px;"', trigger())));
            await new Promise(r => setTimeout(r, 0));

            const triggerElement = query(wrapper, SELECTORS.TRIGGER);
            const card = query(wrapper, SELECTORS.ITEM);
            const { x, y } = centerOf(triggerElement);

            pointerDown(triggerElement, x, y);
            expect(card.hasAttribute(ATTRS.STATE)).toBe(false);
            pointerMove(x + 10, y + 10);
            pointerUp(x + 10, y + 10);
            expect(onDragStartFn).not.toHaveBeenCalled();

            readyState.mockReturnValue('complete');
            document.dispatchEvent(new Event('DOMContentLoaded'));
            await new Promise(r => setTimeout(r, 0));

            pointerDown(triggerElement, x, y);
            expect(card.getAttribute(ATTRS.STATE)).toBe(STATES.PASSIVE);
            pointerMove(x + 10, y + 10);
            pointerUp(x + 10, y + 10);
            expect(onDragStartFn).toHaveBeenCalledTimes(1);

            off();
            readyState.mockRestore();
        });

        test('delegation picks up a dynamic trigger', async () => {
            const onDragStartFn = vi.fn();
            const off = onDragStart(onDragStartFn);

            const wrapper = appendWrapper(scope('', 'style="width:100px;"',
                item('name:card', 'style="height:30px;"', trigger())));
            await new Promise(r => setTimeout(r, 0));

            const triggerElement = query(wrapper, SELECTORS.TRIGGER);
            const card = query(wrapper, SELECTORS.ITEM);
            const { x, y } = centerOf(triggerElement);

            pointerDown(triggerElement, x, y);
            expect(card.getAttribute(ATTRS.STATE)).toBe(STATES.PASSIVE);
            pointerMove(x + 10, y + 10);
            pointerUp(x + 10, y + 10);
            expect(onDragStartFn).toHaveBeenCalledTimes(1);

            off();
        });
    });
});
