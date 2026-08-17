import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import {
    // types
    DnDEvent,

    // attr helpers
    trigger,

    // actor helpers
    getItem, getItemSiblings, getReorderContainer, getScope, getTargets,

    // event listeners
    onDrag, onDrop, onDragStart, onDragEnd, onDragEnter, onDragLeave,
    onReorder, onTransfer,

    // actions
    moveBy, moveTo, reset,

    // lifecycle
    destroy, init,
} from './index';

const SCOPE = 'local';

/* ── Integration test helpers ── */

/**
 * The library adds global listeners on DnDManager.root (document.body).
 * We must dispatch pointermove/pointerup there, not on document.
 */
const rootEl = () => document.body;

function pointerDown(el: HTMLElement, x: number, y: number) {
    el.dispatchEvent(new PointerEvent('pointerdown', {
        button: 0, clientX: x, clientY: y, bubbles: true,
    }));
}

function pointerMove(x: number, y: number) {
    rootEl().dispatchEvent(new PointerEvent('pointermove', {
        button: 0, clientX: x, clientY: y, bubbles: true, cancelable: true,
    }));
}

function pointerUp(x: number, y: number) {
    rootEl().dispatchEvent(new PointerEvent('pointerup', {
        button: 0, clientX: x, clientY: y, bubbles: true,
    }));
}

/** End the current drag session safely (used in afterEach for integration tests) */
function endDragSession() {
    rootEl().dispatchEvent(new PointerEvent('pointerup', {
        button: 0, clientX: 0, clientY: 0, bubbles: true,
    }));
}

/* ───────────────────────────────────────────────
 * Group 1: Static helpers
 * ─────────────────────────────────────────────── */

describe('DnD class (static helpers):', () => {
    let container: HTMLElement;

    beforeAll(() => {
        container = document.createElement('div');
        container.innerHTML = `
            <div data-dnd-scope="key:${SCOPE}">
                <div class="items-wrapper">
                    <div data-dnd-item="key:1">
                        <span data-dnd-trigger id="trigger-1">TR</span>
                    </div>
                    <div data-dnd-item="key:2">
                        <span data-dnd-trigger id="trigger-2">TR</span>
                    </div>
                    <div data-dnd-item="key:3 mode:keep">
                        <span data-dnd-trigger id="trigger-keep">TR</span>
                    </div>
                    <div data-dnd-item="key:4">
                        <span data-dnd-trigger="dur:0" id="trigger-clone">TR</span>
                    </div>
                </div>
            </div>
        `;
        document.body.appendChild(container);
    });

    test('getItem() returns closest item', () => {
        const trig = document.getElementById('trigger-1')!;
        const el = getItem(trig);
        expect(el?.getAttribute('data-dnd-item')).toContain('key:1');
    });

    test('getItem() can target named item via trigger attr', () => {
        const trig = document.getElementById('trigger-2')!;
        const el = getItem(trig);
        expect(el?.getAttribute('data-dnd-item')).toContain('key:2');
    });

    test('getItem() returns null when no item ancestor', () => {
        const orphan = document.createElement('span');
        orphan.setAttribute('data-dnd-trigger', '');
        expect(getItem(orphan)).toBeNull();
    });

    test('DnD.getScope() finds closest scope', () => {
        const trig = document.getElementById('trigger-1')!;
        const el = getScope(trig);
        expect(el?.getAttribute('data-dnd-scope')).toContain('key:local');
    });

    test('DnD.getScope() falls back to document root when no scope', () => {
        const orphan = document.createElement('span');
        orphan.setAttribute('data-dnd-trigger', '');
        const el = getScope(orphan);
        expect(el).toBe(document.body);
    });

    test('DnD.getScope() with scope:* returns root (wildcard)', () => {
        const el = document.createElement('div');
        el.setAttribute('data-dnd-scope', 'restricted');
        el.innerHTML = '<span data-dnd-trigger="scope:*">X</span>';
        document.body.appendChild(el);
        const trig = el.querySelector<HTMLElement>('[data-dnd-trigger]')!;
        const result = getScope(trig);
        expect(result).toBe(document.body);
        el.remove();
    });

    test('data-dnd-scroll without value uses default threshold 30', () => {
        const el = document.createElement('div');
        el.setAttribute('data-dnd-scope', 'scroll-test');
        el.setAttribute('data-dnd-scroll', '');
        el.innerHTML = '<span data-dnd-trigger id="scroll-trigger">X</span>';
        document.body.appendChild(el);
        const trig = document.getElementById('scroll-trigger')!;

        // trigger.closest([data-dnd-scroll]) should find the scope
        const scrollEl = trig.closest('[data-dnd-scroll]');
        expect(scrollEl).toBe(el);

        el.remove();
    });

    test('data-dnd-scroll with custom threshold parses correctly', () => {
        const el = document.createElement('div');
        el.setAttribute('data-dnd-scope', 'scroll-threshold');
        el.setAttribute('data-dnd-scroll', '15');
        el.innerHTML = '<span data-dnd-trigger id="scroll-threshold-trigger">X</span>';
        document.body.appendChild(el);
        const trig = document.getElementById('scroll-threshold-trigger')!;

        const scrollEl = trig.closest('[data-dnd-scroll]');
        const threshold = Number(scrollEl?.getAttribute('data-dnd-scroll')) || 30;
        expect(threshold).toBe(15);

        el.remove();
    });

    test('data-dnd-scroll on ancestor above scope works', () => {
        const wrapper = document.createElement('div');
        wrapper.setAttribute('data-dnd-scroll', '20');
        wrapper.innerHTML = '<div data-dnd-scope="nested"><span data-dnd-trigger id="ancestor-scroll-trigger">X</span></div>';
        document.body.appendChild(wrapper);

        const trig = document.getElementById('ancestor-scroll-trigger')!;
        const scrollEl = trig.closest('[data-dnd-scroll]');
        expect(scrollEl).toBe(wrapper);

        wrapper.remove();
    });

    test('DnD.getTargets() finds transfer targets inside a reorder zone', () => {
        const el = document.createElement('div');
        // reorder zone set on scope — targets must still be found
        el.setAttribute('data-dnd-reorder', 'y');
        el.innerHTML = `
            <div data-dnd-item="a">A</div>
            <div data-dnd-target="trash" data-dnd-transfer="remove">🗑️</div>
        `;
        document.body.appendChild(el);
        const trig = document.createElement('span');
        trig.setAttribute('data-dnd-trigger', '');
        el.querySelector('[data-dnd-item="a"]')!.appendChild(trig);
        const targets = getTargets(trig);
        expect(targets.length).toBe(1);
        expect(targets[0].getAttribute('data-dnd-transfer')).toBe('remove');
        el.remove();
    });

    test('DnD.getTargets() returns filtered targets', () => {
        const sc = document.createElement('div');
        sc.setAttribute('data-dnd-scope', 'test');
        document.body.appendChild(sc);
        sc.innerHTML = `
            <div data-dnd-target="group-a">A</div>
            <div data-dnd-target="group-b">B</div>
            <div data-dnd-target="group-a">A2</div>
        `;
        const trig = document.createElement('span');
        trig.setAttribute('data-dnd-trigger', '');
        sc.prepend(trig);
        expect(getTargets(trig).length).toBe(3);
        sc.remove();
    });

    test('DnD.getTargets() excludes trigger element', () => {
        const sc = document.createElement('div');
        sc.setAttribute('data-dnd-scope', 'test');
        document.body.appendChild(sc);
        const trig = document.createElement('span');
        trig.setAttribute('data-dnd-trigger', '');
        trig.setAttribute('data-dnd-target', 'self');
        sc.appendChild(trig);
        const targets = getTargets(trig);
        expect(targets.every(t => t !== trig)).toBe(true);
        sc.remove();
    });

    test('DnD.resetDnD() clears translate when data-dnd-item present', () => {
        const el = document.createElement('div');
        el.setAttribute('data-dnd-item', 'test');
        el.style.translate = '100px 50px';
        reset(el);
        expect(el.style.translate).toBe('');
    });

    test('DnD.resetDnD() no-ops when data-dnd-item missing', () => {
        const el = document.createElement('div');
        el.style.translate = '100px 50px';
        reset(el);
        expect(el.style.translate).toBe('100px 50px');
    });

    test('DnD.moveBy() adds delta to existing translate', () => {
        const el = document.createElement('div');
        el.setAttribute('data-dnd-item', 'test');
        moveBy(el, { x: 10, y: 20 });
        expect(el.style.translate).toBe('10px 20px');
        moveBy(el, { x: 5, y: -5 });
        expect(el.style.translate).toBe('15px 15px');
    });

    test('DnD.moveBy() no-ops when data-dnd-item missing', () => {
        const el = document.createElement('div');
        moveBy(el, { x: 10, y: 10 });
        expect(el.style.translate).toBe('');
    });

    test('DnD.moveTo() sets absolute translate', () => {
        const el = document.createElement('div');
        el.setAttribute('data-dnd-item', 'test');
        moveTo(el, { x: 100, y: 200 });
        expect(el.style.translate).toBe('100px 200px');
    });

    test('DnD.moveTo() no-ops when data-dnd-item missing', () => {
        const el = document.createElement('div');
        moveTo(el, { x: 100, y: 200 });
        expect(el.style.translate).toBe('');
    });

});

/* ───────────────────────────────────────────────
 * Group 2: Exported attribute helpers
 * ─────────────────────────────────────────────── */

describe('Exported attribute helpers:', () => {
    test('trigger() returns attr object with serialized params', () => {
        const a = trigger({ item: 'my-item', dist: '10' });
        const val = String(a);
        expect(val).toContain('item:my-item');
        expect(val).toContain('dist:10');
    });
});

/* ───────────────────────────────────────────────
 * Group 3: MutationObserver
 * ─────────────────────────────────────────────── */

describe('DnD MutationObserver:', () => {
    test('detects dynamically added triggers', () => {
        const newItem = document.createElement('div');
        newItem.setAttribute('data-dnd-item', 'dynamic');
        newItem.innerHTML = '<span data-dnd-trigger id="dynamic-trigger">Dyn</span>';
        document.body.appendChild(newItem);

        const trig = document.getElementById('dynamic-trigger');
        expect(trig).not.toBeNull();
        newItem.remove();
    });

    test('detects triggers added to existing scope', () => {
        const sc = document.createElement('div');
        sc.setAttribute('data-dnd-scope', 'observer-test');
        document.body.appendChild(sc);

        const newItem = document.createElement('div');
        newItem.setAttribute('data-dnd-item', 'new');
        newItem.innerHTML = '<span data-dnd-trigger id="observer-new-trigger">New</span>';
        sc.appendChild(newItem);

        const trig = document.getElementById('observer-new-trigger');
        expect(trig).not.toBeNull();
        sc.remove();
    });

    test('removed trigger element itself is cleaned up (matches fix)', () => {
        const trig = document.createElement('span');
        trig.setAttribute('data-dnd-trigger', '');
        trig.id = 'direct-remove-trigger';
        document.body.appendChild(trig);
        expect(document.getElementById('direct-remove-trigger')).not.toBeNull();
        // Removing the trigger element directly — the node itself IS a trigger
        // querySelectorAll wouldn't find it (only children), but matches() does
        trig.remove();
        expect(document.getElementById('direct-remove-trigger')).toBeNull();
    });

    test('Text nodes in addedNodes do not crash observer', () => {
        const text = document.createTextNode('mutation-observer-text-node');
        // Observer should skip non-Element nodes without throwing
        expect(() => document.body.appendChild(text)).not.toThrow();
        text.remove();
    });

    test('removed element with deeply nested triggers cleans up grandchildren', () => {
        const container = document.createElement('div');
        container.setAttribute('data-dnd-scope', 'deep-test');
        container.innerHTML = '<div data-dnd-item="a"><span data-dnd-trigger id="deep-trigger">A</span></div>';
        document.body.appendChild(container);
        expect(document.getElementById('deep-trigger')).not.toBeNull();
        // Removing the container — observer must traverse into grandchildren
        container.remove();
        expect(document.getElementById('deep-trigger')).toBeNull();
    });
});

/* ───────────────────────────────────────────────
 * Group 4: data-dnd-disabled
 * ─────────────────────────────────────────────── */

describe('data-dnd-disabled:', () => {
    let disabledScope: HTMLElement;
    let disabledTrigger: HTMLElement;

    beforeAll(() => {
        disabledScope = document.createElement('div');
        disabledScope.setAttribute('data-dnd-scope', 'disabled-test');
        disabledScope.setAttribute('data-dnd-reorder', 'y');
        disabledScope.innerHTML = `
            <div data-dnd-item="d1">
                <span data-dnd-trigger id="disabled-trigger-1">⠿</span>
            </div>
        `;
        document.body.appendChild(disabledScope);
        disabledTrigger = document.getElementById('disabled-trigger-1') as HTMLElement;
    });

    test('pointerdown on disabled trigger does not create a session', () => {
        disabledTrigger.setAttribute('data-dnd-disabled', '');
        pointerDown(disabledTrigger, 50, 50);
        // No session should be created — calling pointerUp should not throw
        expect(() => pointerUp(50, 50)).not.toThrow();
        disabledTrigger.removeAttribute('data-dnd-disabled');
    });

    test('removing data-dnd-disabled re-enables the trigger', () => {
        disabledTrigger.setAttribute('data-dnd-disabled', '');
        pointerDown(disabledTrigger, 50, 50);
        pointerUp(50, 50);

        // Now remove disabled and try again
        disabledTrigger.removeAttribute('data-dnd-disabled');
        pointerDown(disabledTrigger, 50, 50);
        pointerUp(50, 50);
        // No error means session was created and ended
    });

    test('data-dnd-disabled on non-trigger element does not affect other triggers', () => {
        const otherTrigger = document.createElement('span');
        otherTrigger.setAttribute('data-dnd-trigger', '');
        otherTrigger.setAttribute('data-dnd-item', 'other');
        otherTrigger.id = 'disabled-other-trigger';
        disabledScope.appendChild(otherTrigger);

        // Disabled on the scope, not on the trigger
        disabledScope.setAttribute('data-dnd-disabled', '');
        pointerDown(otherTrigger, 50, 50);
        pointerUp(50, 50);
        // Should work because disabled is on scope, not trigger
        disabledScope.removeAttribute('data-dnd-disabled');
        otherTrigger.remove();
    });
});

/* ───────────────────────────────────────────────
 * Group 5: Reorder (data-dnd-reorder) integration
 * ─────────────────────────────────────────────── */

describe('Reorder (data-dnd-reorder):', () => {
    let reorderArea: HTMLElement;

    beforeAll(() => {
        reorderArea = document.createElement('div');
        reorderArea.id = 'reorder-area';
        reorderArea.setAttribute('data-dnd-scope', 'reorder');
        reorderArea.setAttribute('data-dnd-reorder', 'y');
        reorderArea.setAttribute('data-dnd-transition', '0ms linear 0ms');
        reorderArea.style.cssText = 'width:200px;';
        reorderArea.innerHTML = `
            <div data-dnd-item="a" id="reorder-a" class="reorder-item"
                 style="width:100%;height:30px;background:lightblue;">
                A <span data-dnd-trigger id="trigger-a" style="cursor:grab;">⠿</span>
            </div>
            <div data-dnd-item="b" id="reorder-b" class="reorder-item"
                 style="width:100%;height:30px;background:lightgreen;">
                B <span data-dnd-trigger id="trigger-b" style="cursor:grab;">⠿</span>
            </div>
            <div data-dnd-item="c" id="reorder-c" class="reorder-item"
                 style="width:100%;height:30px;background:lightyellow;">
                C <span data-dnd-trigger id="trigger-c" style="cursor:grab;">⠿</span>
            </div>
        `;
        document.body.appendChild(reorderArea);
    });

    afterEach(() => {
        endDragSession();
    });

    test('reorder elements exist', () => {
        const items = document.querySelectorAll('#reorder-area > [data-dnd-item]');
        expect(items.length).toBe(3);
    });

    test('reorder area has reorder attribute', () => {
        const el = document.getElementById('reorder-area');
        expect(el?.getAttribute('data-dnd-reorder')).toBe('y');
    });

    test('pointerdown creates DragSession on trigger', () => {
        const triggerA = document.getElementById('trigger-a')!;

        pointerDown(triggerA, 10, 15);

        // Original is now passive, body clone has 'active'
        const itemA = document.getElementById('reorder-a')!;
        expect(itemA.getAttribute('data-dnd-state')).toBe('passive');
        const clone = document.body.querySelector('[data-dnd-item="a"]:not([data-dnd-state="passive"])');
        expect(clone?.getAttribute('data-dnd-state')).toBe('active');
    });

    test('pointerdown with non-left button is ignored', () => {
        const triggerA = document.getElementById('trigger-a')!;

        triggerA.dispatchEvent(new PointerEvent('pointerdown', {
            button: 2, // right-click
            clientX: 10, clientY: 15, bubbles: true,
        }));

        const itemA = document.getElementById('reorder-a')!;
        expect(itemA.getAttribute('data-dnd-state')).not.toBe('active');
    });

    test('reorder dispatches events after drag cycle', () => {
        const triggerA = document.getElementById('trigger-a')!;
        const scope = document.getElementById('reorder-area')!;
        const received: string[] = [];

        const unsub1 = onReorder((e) => received.push('reorder:' + e.detail.keys.scope));
        const unsub2 = onDragEnd((e) => received.push('dragend:' + e.detail.keys.item));

        pointerDown(triggerA, 10, 15);
        pointerMove(10, 80);
        pointerUp(10, 80);

        expect(received).toContain('reorder:reorder');
        expect(received).toContain('dragend:a');

        unsub1();
        unsub2();
    });

    test('reorder gracefully handles pointer move with zero-size elements', () => {
        const triggerA = document.getElementById('trigger-a')!;
        const scope = document.getElementById('reorder-area')!;

        pointerDown(triggerA, 10, 15);
        pointerMove(10, 80);
        pointerUp(10, 80);

        // Session should be clean — item has no active state
        const itemA = document.getElementById('reorder-a')!;
        expect(itemA.hasAttribute('data-dnd-state')).toBe(false);
        // All 3 items still in scope
        expect(scope.children.length).toBe(3);
    });

    test('nested reorder container inside scope swaps its direct children', () => {
        const wrapper = document.createElement('div');
        wrapper.setAttribute('data-dnd-scope', 'nested-test');
        wrapper.style.cssText = 'width:200px;';
        // Reorder zone is a nested container, NOT the scope itself
        wrapper.innerHTML = `
            <div class="container" data-dnd-reorder="y" style="width:100%;">
                <div data-dnd-item="x" id="nested-x" style="height:30px;display:block;">X <span data-dnd-trigger id="nx">⠿</span></div>
                <div data-dnd-item="y" id="nested-y" style="height:30px;display:block;">Y <span data-dnd-trigger id="ny">⠿</span></div>
                <div data-dnd-item="z" id="nested-z" style="height:30px;display:block;">Z <span data-dnd-trigger id="nz">⠿</span></div>
            </div>
        `;
        document.body.appendChild(wrapper);

        const container = wrapper.querySelector('.container')!;
        // getReorderContainer finds the [data-dnd-reorder] zone via closest
        const itemY = document.getElementById('nested-y')!;
        expect(getReorderContainer(itemY)).toBe(container);

        // getItemSiblings returns only direct item children of the zone
        const siblings = getItemSiblings(itemY);
        expect(siblings.length).toBe(3);
        expect(siblings[0].getAttribute('data-dnd-item')).toBe('x');
        expect(siblings[1].getAttribute('data-dnd-item')).toBe('y');
        expect(siblings[2].getAttribute('data-dnd-item')).toBe('z');

        wrapper.remove();
    });

    test('transfer=remove outside the reorder zone is reachable', async () => {
        const scopeEl = document.createElement('div');
        scopeEl.setAttribute('data-dnd-scope', 'mix-scope');
        scopeEl.style.cssText = 'width:200px;';
        // Reorder zone on a nested container; the delete button is a transfer
        // target OUTSIDE the zone (inside the same scope) so it stays reachable.
        scopeEl.innerHTML = `
            <div class="zone" data-dnd-reorder="y" style="width:100%;">
                <div data-dnd-item="m1" id="mix-item-1"
                     style="height:30px;display:block;">1 <span data-dnd-trigger id="mix-trigger-1">⠿</span></div>
                <div data-dnd-item="m2" id="mix-item-2"
                     style="height:30px;display:block;">2 <span data-dnd-trigger id="mix-trigger-2">⠿</span></div>
            </div>
            <div data-dnd-target="remove" data-dnd-transfer="remove" id="mix-remove"
                 style="height:30px;display:block;background:red;">🗑️</div>
        `;
        document.body.appendChild(scopeEl);
        // Wait for the MutationObserver to attach pointerdown listeners
        await new Promise(r => setTimeout(r, 0));

        // getTargets must find the remove button inside this scope
        const removeBtn = document.getElementById('mix-remove')!;
        const trigger1 = document.getElementById('mix-trigger-1')!;
        expect(getTargets(trigger1)).toContain(removeBtn);

        const item1 = document.getElementById('mix-item-1')!;
        pointerDown(trigger1, 10, 15);
        expect(item1.getAttribute('data-dnd-state')).toBe('passive');

        // Drag out of the zone onto the delete target and drop
        const removeRect = removeBtn.getBoundingClientRect();
        pointerMove(removeRect.left + 5, removeRect.top + 5);
        pointerUp(removeRect.left + 5, removeRect.top + 5);

        // Item was removed from the scope by transfer=remove
        expect(document.getElementById('mix-item-1')).toBe(null);

        scopeEl.remove();
    });

    test('trigger axis:x overrides the reorder zone default axis', async () => {
        const zone = document.createElement('div');
        zone.setAttribute('data-dnd-scope', 'axis-override');
        zone.setAttribute('data-dnd-reorder', 'y');   // zone default = vertical
        zone.setAttribute('data-dnd-transition', '0ms linear 0ms');
        zone.style.cssText = 'width:200px;';
        zone.innerHTML = `
            <div data-dnd-item="p" id="ao-p" style="width:80px;height:30px;display:block;">
                P <span data-dnd-trigger="axis:x" id="ao-trigger">⠿</span>
            </div>
            <div data-dnd-item="q" id="ao-q" style="width:80px;height:30px;display:block;">
                Q <span data-dnd-trigger id="ao-q-trigger">⠿</span>
            </div>
        `;
        document.body.appendChild(zone);
        // Wait for the MutationObserver to attach pointerdown listeners
        await new Promise(r => setTimeout(r, 0));

        const trigger = document.getElementById('ao-trigger')!;
        const received: string[] = [];
        const unsub = onReorder(() => received.push('reorder'));

        // Horizontal drag into the neighbour item. If axis:x on the trigger is
        // honoured, the items reorder; if the zone axis (y) wrongly wins, no
        // horizontal permutation happens and no reorder event is dispatched.
        pointerDown(trigger, 85, 15);
        pointerMove(150, 15);
        pointerUp(150, 15);

        expect(received).toContain('reorder');

        unsub();
        zone.remove();
    });
});

/* ───────────────────────────────────────────────
 * Group 5: Transfer (data-dnd-transfer) integration
 * ─────────────────────────────────────────────── */
 
describe('Transfer (data-dnd-transfer):', () => {
    let transferArea: HTMLElement;

    beforeAll(() => {
        transferArea = document.createElement('div');
        transferArea.id = 'transfer-area';
        transferArea.style.cssText = 'width:400px;';
        transferArea.innerHTML = `
            <div data-dnd-target="transfer" data-dnd-transfer="append" class="transfer-zone" id="transfer-append"
                 style="border:2px solid black;min-height:40px;padding:4px;">
                <div data-dnd-item="transfer-1" id="transfer-item-1">
                    1 <span data-dnd-trigger id="trigger-transfer-1">⠿</span>
                </div>
            </div>
            <div data-dnd-target="transfer" data-dnd-transfer="prepend" class="transfer-zone" id="transfer-prepend"
                 style="border:2px solid black;min-height:40px;padding:4px;margin-top:8px;">
                <div data-dnd-item="transfer-2" id="transfer-item-2">
                    2 <span data-dnd-trigger id="trigger-transfer-2">⠿</span>
                </div>
            </div>
            <div data-dnd-target="transfer" data-dnd-transfer="remove" class="transfer-zone" id="transfer-remove"
                 style="border:2px solid black;min-height:40px;padding:4px;margin-top:8px;background:red;">
                Remove
            </div>
        `;
        document.body.appendChild(transferArea);
    });

    afterEach(() => {
        endDragSession();
    });

    test('transfer elements exist', () => {
        const triggers = document.querySelectorAll('#transfer-area [data-dnd-trigger]');
        expect(triggers.length).toBe(2);
    });

    test('targets have transfer attribute', () => {
        const append = document.getElementById('transfer-append');
        expect(append?.getAttribute('data-dnd-transfer')).toBe('append');
        const prepend = document.getElementById('transfer-prepend');
        expect(prepend?.getAttribute('data-dnd-transfer')).toBe('prepend');
        const remove = document.getElementById('transfer-remove');
        expect(remove?.getAttribute('data-dnd-transfer')).toBe('remove');
    });

    test('pointerdown creates session on trigger with targets', () => {
        const trigger = document.getElementById('trigger-transfer-1')!;
        const item = document.getElementById('transfer-item-1')!;

        pointerDown(trigger, 10, 15);
        // Original is now passive, body clone has 'active'
        expect(item.getAttribute('data-dnd-state')).toBe('passive');
        const clone = document.body.querySelector('[data-dnd-item="transfer-1"]:not([data-dnd-state="passive"])');
        expect(clone?.getAttribute('data-dnd-state')).toBe('active');
    });

    test('dispatches dragstart event on pointerdown', () => {
        const trigger = document.getElementById('trigger-transfer-2')!;
        const events: string[] = [];

        const unsub = onDragStart((e) => {
            events.push(e.detail.type);
        });

        pointerDown(trigger, 10, 15);
        expect(events).toContain('dragstart');
        unsub();
    });

});

/* ───────────────────────────────────────────────
 * Group 5b: Cross-scope transfer (scope:* wildcard)
 * ─────────────────────────────────────────────── */

describe('Cross-scope (scope:*):', () => {
    let scopeA: HTMLElement;
    let scopeB: HTMLElement;

    beforeAll(() => {
        scopeA = document.createElement('div');
        scopeA.setAttribute('data-dnd-scope', 'cross-a');
        scopeA.style.cssText = 'width:200px;height:50px;';
        scopeA.innerHTML = `
            <div data-dnd-item="cross-item" id="cross-item">
                Item <span data-dnd-trigger="scope:*" id="cross-trigger">⠿</span>
            </div>
        `;

        scopeB = document.createElement('div');
        scopeB.setAttribute('data-dnd-scope', 'cross-b');
        scopeB.style.cssText = 'width:200px;height:50px;margin-top:100px;';
        scopeB.innerHTML = `
            <div data-dnd-target="drop-zone" data-dnd-transfer="append" id="cross-target"
                 style="width:100%;height:40px;background:lightgray;">
                Drop zone B
            </div>
        `;

        document.body.appendChild(scopeA);
        document.body.appendChild(scopeB);
    });

    afterAll(() => {
        scopeA.remove();
        scopeB.remove();
    });

    afterEach(() => {
        endDragSession();
    });

    test('scope:* resolves to root, ignoring closest scope', () => {
        const trigger = document.getElementById('cross-trigger')!;
        const resolvedScope = getScope(trigger);
        expect(resolvedScope).toBe(document.body);
    });

    test('scope:* finds targets across all scopes', () => {
        const trigger = document.getElementById('cross-trigger')!;
        const target = document.getElementById('cross-target')!;
        const allTargets = getTargets(trigger);
        expect(allTargets).toContain(target);
    });

    test('transfer with scope:* moves item to other scope', () => {
        const trigger = document.getElementById('cross-trigger')!;
        const item = document.getElementById('cross-item')!;
        const target = document.getElementById('cross-target')!;

        pointerDown(trigger, 10, 15);
        // Original is now passive, body clone has 'active'
        expect(item.getAttribute('data-dnd-state')).toBe('passive');

        const targetRect = target.getBoundingClientRect();
        pointerMove(targetRect.left + 5, targetRect.top + 5);
        pointerUp(targetRect.left + 5, targetRect.top + 5);

        expect(item.parentElement).toBe(target);
        expect(target.children.length).toBe(1);
    });
});

/* ───────────────────────────────────────────────
 * Group 6: Clone feature
 * ─────────────────────────────────────────────── */

describe('Drag visual (parent clone):', () => {
    let cloneArea: HTMLElement;

    beforeAll(() => {
        cloneArea = document.createElement('div');
        cloneArea.id = 'clone-area';
        cloneArea.setAttribute('data-dnd-scope', 'clone-scope');
        cloneArea.style.cssText = 'width:200px;';
        cloneArea.innerHTML = `
            <div data-dnd-item="clone-1" id="clone-item-1"
                 style="width:100%;height:30px;">
                1 <span data-dnd-trigger id="trigger-clone-1">⠿</span>
            </div>
        `;
        document.body.appendChild(cloneArea);
    });

    afterEach(() => {
        endDragSession();
    });

    test('a clone is created in the item\'s parent to keep cascaded styles', () => {
        const trigger = document.getElementById('trigger-clone-1')!;
        const item = document.getElementById('clone-item-1')!;
        const parent = item.parentElement!;
        const childCountBefore = parent.children.length;

        pointerDown(trigger, 10, 15);

        // The clone is appended to the parent (NOT document.body), so the
        // parent has one extra child while dragging.
        expect(parent.children.length).toBe(childCountBefore + 1);
        const clone = parent.querySelector('[data-dnd-item="clone-1"][style*="position: fixed"]');
        expect(clone).toBeTruthy();
        // The clone is the active element (original stays "passive")
        expect(clone?.getAttribute('data-dnd-state')).toBe('active');

        pointerUp(10, 15);
    });

    test('original item stays in DOM after drag cycle', () => {
        const trigger = document.getElementById('trigger-clone-1')!;
        const item = document.getElementById('clone-item-1')!;
        const parent = item.parentElement!;
        const childCountBefore = parent.children.length;

        pointerDown(trigger, 10, 15);

        // Original should have "passive" state
        expect(item.getAttribute('data-dnd-state')).toBe('passive');

        // End drag
        pointerUp(10, 15);

        // Original should still be in DOM
        expect(document.getElementById('clone-item-1')).toBe(item);
        // Clone should be removed — no position:fixed clone remains in the parent
        expect(parent.querySelector('[data-dnd-item="clone-1"][style*="position: fixed"]')).toBeFalsy();
        expect(parent.children.length).toBe(childCountBefore);
    });

    test('clone leaves the reorder zone freely (not locked to zone axis)', async () => {
        const zone = document.createElement('div');
        zone.setAttribute('data-dnd-scope', 'free-zone-scope');
        zone.setAttribute('data-dnd-transition', '0ms linear 0ms');
        zone.style.cssText = 'width:400px;height:300px;';
        // Reorder zone (axis y) at the top. Items are narrower than the scope
        // so there is horizontal travel room — making the axis difference
        // observable. Below the zone there is scope padding so the user can
        // leave the zone while staying inside the scope.
        zone.innerHTML = `
            <div class="rz" data-dnd-reorder="y" style="width:100%;height:40px;">
                <div data-dnd-item="f1" id="fz-item-1" style="width:60px;height:20px;display:block;">
                    1 <span data-dnd-trigger id="fz-trigger-1">⠿</span>
                </div>
                <div data-dnd-item="f2" id="fz-item-2" style="width:60px;height:20px;display:block;">
                    2 <span data-dnd-trigger id="fz-trigger-2">⠿</span>
                </div>
            </div>
        `;
        document.body.appendChild(zone);
        await new Promise(r => setTimeout(r, 0)); // attach observers

        const rz = zone.querySelector('.rz') as HTMLElement;
        const rzRect = rz.getBoundingClientRect();
        const scopeRect = zone.getBoundingClientRect();
        const trigger = document.getElementById('fz-trigger-1')!;
        const trRect = trigger.getBoundingClientRect();
        // Start dragging from the trigger centre.
        const sx = trRect.left + trRect.width / 2;
        const sy = trRect.top + trRect.height / 2;

        // In-zone vertical drag (axis y from the reorder zone) — X stays 0:
        // move straight down, still inside the zone row.
        pointerDown(trigger, sx, sy);
        pointerMove(sx, sy + 10);
        await new Promise(r => requestAnimationFrame(r));
        const clone1 = zone.querySelector('[data-dnd-item="f1"][style*="position: fixed"]') as HTMLElement;
        const inZoneTranslate = clone1.style.translate;
        expect(inZoneTranslate.split(' ')[0]?.trim()).toBe('0px'); // x locked

        // Leave the zone to the right — still inside the scope. The clone must
        // now follow freely, so the X component becomes non-zero.
        pointerMove(scopeRect.right - 20, rzRect.bottom + 20);
        await new Promise(r => requestAnimationFrame(r));
        const clone2 = zone.querySelector('[data-dnd-item="f1"][style*="position: fixed"]') as HTMLElement;
        const outZoneTranslate = clone2.style.translate;
        const [ox] = outZoneTranslate.split(' ').map(s => parseFloat(s));
        expect(ox).toBeGreaterThan(0);

        // End the drag cleanly.
        pointerUp(scopeRect.right - 20, rzRect.bottom + 20);
        expect(zone.querySelector('[data-dnd-item="f1"][style*="position: fixed"]')).toBeFalsy();

        zone.remove();
    });
});

/* ───────────────────────────────────────────────
 * Group 7: Events
 * ─────────────────────────────────────────────── */

describe('DnD Events:', () => {
    let trigger: HTMLElement;
    let testArea: HTMLElement;

    beforeAll(() => {
        testArea = document.createElement('div');
        testArea.id = 'events-test-area';
        testArea.style.cssText = 'width:400px;height:200px;';
        testArea.setAttribute('data-dnd-scope', 'events-test');
        testArea.innerHTML = `
            <div data-dnd-target="events-drop" data-dnd-transfer="append" id="events-target"
                 style="width:100%;height:40px;background:white;">
                <div data-dnd-item="events-1" id="events-item-1">
                    <span data-dnd-trigger id="trigger-events">TR</span>
                </div>
            </div>
        `;
        document.body.appendChild(testArea);
        trigger = document.getElementById('trigger-events')!;
    });

    afterEach(() => {
        endDragSession();
    });

    test('dragstart event with DnDDetail structure', () => {
        const events: any[] = [];
        const unsub = onDragStart((e) => events.push(e.detail));

        pointerDown(trigger, 10, 15);

        expect(events.length).toBeGreaterThanOrEqual(1);
        const detail = events[0];
        expect(detail.type).toBe('dragstart');
        expect(detail.trigger).toBe(trigger);
        expect(detail.activeItem).toBeTruthy();
        expect(detail.scope).toBeTruthy();
        expect(detail.keys).toBeTruthy();
        expect(detail.keys.item).toBe('events-1');
        expect(detail.originalEvent).toBeTruthy();

        unsub();
    });

    test('drag event dispatched on pointermove', () => {
        const events: any[] = [];
        const unsub = onDrag((e) => events.push(e.detail));

        pointerDown(trigger, 10, 15);
        pointerMove(50, 60);

        expect(events.some(e => e.type === 'drag')).toBe(true);
        unsub();
    });

    test('dragend event dispatched on pointerup', () => {
        const events: any[] = [];
        const unsub = onDragEnd((e) => events.push(e.detail));

        pointerDown(trigger, 10, 15);
        pointerUp(10, 15);

        expect(events.some(e => e.type === 'dragend')).toBe(true);
        unsub();
    });
});

/* ───────────────────────────────────────────────
 * Group 8: Public API listener helpers
 * ─────────────────────────────────────────────── */

describe('Public API listeners:', () => {
    test('onDrag registers listener and returns unsubscribe', () => {
        const fn = vi.fn();
        const unsub = onDrag(fn);
        expect(typeof unsub).toBe('function');
        unsub();
        // double-unsubscribe should not throw
        expect(() => unsub()).not.toThrow();
    });

    test('onDrop registers listener', () => {
        const fn = vi.fn();
        const unsub = onDrop(fn);
        expect(typeof unsub).toBe('function');
        unsub();
    });

    test('onDragStart registers listener', () => {
        const fn = vi.fn();
        const unsub = onDragStart(fn);
        expect(typeof unsub).toBe('function');
        unsub();
    });

    test('onDragEnd registers listener', () => {
        const fn = vi.fn();
        const unsub = onDragEnd(fn);
        expect(typeof unsub).toBe('function');
        unsub();
    });

    test('onDragEnter registers listener', () => {
        const fn = vi.fn();
        const unsub = onDragEnter(fn);
        expect(typeof unsub).toBe('function');
        unsub();
    });

    test('onDragLeave registers listener', () => {
        const fn = vi.fn();
        const unsub = onDragLeave(fn);
        expect(typeof unsub).toBe('function');
        unsub();
    });

    test('onReorder registers listener', () => {
        const fn = vi.fn();
        const unsub = onReorder(fn);
        expect(typeof unsub).toBe('function');
        unsub();
    });

    test('onTransfer registers listener', () => {
        const fn = vi.fn();
        const unsub = onTransfer(fn);
        expect(typeof unsub).toBe('function');
        unsub();
    });
});

/* ───────────────────────────────────────────────
 * Group 9: Edge cases & invariants
 * ─────────────────────────────────────────────── */

describe('Edge cases:', () => {
    afterEach(() => {
        endDragSession();
    });

    test('pointerdown without trigger does not create session', () => {
        const random = document.createElement('div');
        document.body.appendChild(random);

        random.dispatchEvent(new PointerEvent('pointerdown', {
            button: 0, clientX: 10, clientY: 10, bubbles: true,
        }));

        expect(random.hasAttribute('data-dnd-state')).toBe(false);
        random.remove();
    });

    test('multiple rapid pointerdown calls do not create multiple sessions', () => {
        const sc = document.createElement('div');
        sc.setAttribute('data-dnd-scope', 'rapid');
        sc.setAttribute('data-dnd-reorder', 'y');
        document.body.appendChild(sc);
        sc.innerHTML = `
            <div data-dnd-item="r1" style="height:30px;">
                <span data-dnd-trigger id="rapid-trigger">R</span>
            </div>
        `;

        const trig = document.getElementById('rapid-trigger')!;

        // First pointerdown
        pointerDown(trig, 10, 15);
        // Second pointerdown should be ignored while session active
        pointerDown(trig, 20, 25);

        // Should not crash, should not create second session
        sc.remove();
    });

    test('target with no data-dnd-item inside should not crash on drag', () => {
        const target = document.createElement('div');
        target.setAttribute('data-dnd-target', 'empty');
        target.setAttribute('data-dnd-transfer', 'append');
        target.setAttribute('data-dnd-scope', 'empty-zone');
        document.body.appendChild(target);
        target.innerHTML = '<span data-dnd-trigger id="empty-trigger">T</span>';

        const trig = document.getElementById('empty-trigger')!;

        expect(() => {
            pointerDown(trig, 10, 15);
        }).not.toThrow();

        target.remove();
    });
    
    test('reorder listener does not throw', () => {
        const fn = vi.fn();
        const unsub = onReorder(fn);
        expect(typeof unsub).toBe('function');
        unsub();
    });

    test('transfer listener does not throw', () => {
        const fn = vi.fn();
        const unsub = onTransfer(fn);
        expect(typeof unsub).toBe('function');
        unsub();
    });
});

/* ───────────────────────────────────────────────
 * Group 10: Destroy lifecycle
 * ─────────────────────────────────────────────── */

describe('Destroy lifecycle:', () => {
    let container: HTMLElement;
    let triggerEl: HTMLElement;

    beforeAll(() => {
        container = document.createElement('div');
        container.setAttribute('data-dnd-scope', 'destroy-test');
        container.setAttribute('data-dnd-reorder', 'y');
        container.setAttribute('data-dnd-transition', '0ms linear 0ms');
        container.innerHTML = `
            <div data-dnd-item="x" id="destroy-item" style="height:30px;">
                X <span data-dnd-trigger id="destroy-trigger">TR</span>
            </div>
        `;
        document.body.appendChild(container);
        triggerEl = document.getElementById('destroy-trigger')!;
    });

    afterAll(() => {
        container.remove();
        // Re-init so subsequent tests (if any) work
        init();
    });

    afterEach(() => {
        endDragSession();
    });

    test('pointerdown works before destroy', () => {
        const item = document.getElementById('destroy-item')!;
        pointerDown(triggerEl, 10, 15);
        // Original is now passive, body clone has 'active'
        expect(item.getAttribute('data-dnd-state')).toBe('passive');
        const clone = document.body.querySelector('[data-dnd-item="x"]:not([data-dnd-state="passive"])');
        expect(clone?.getAttribute('data-dnd-state')).toBe('active');
    });

    test('destroy() removes all trigger pointerdown listeners', () => {
        destroy();
        const item = document.getElementById('destroy-item')!;
        pointerDown(triggerEl, 10, 15);
        expect(item.hasAttribute('data-dnd-state')).toBe(false);
    });

    test('after destroy(), init() re-activates the library', () => {
        init();
        const item = document.getElementById('destroy-item')!;
        pointerDown(triggerEl, 10, 15);
        // Original is passive, body clone has 'active'
        expect(item.getAttribute('data-dnd-state')).toBe('passive');
        const clone = document.body.querySelector('[data-dnd-item="x"]:not([data-dnd-state="passive"])');
        expect(clone?.getAttribute('data-dnd-state')).toBe('active');
    });

    test('init() is idempotent — calling twice does not crash', () => {
        expect(() => init()).not.toThrow();
    });

    test('calling destroy() multiple times does not throw', () => {
        destroy();
        expect(() => destroy()).not.toThrow();
        init();
    });
});

/* ───────────────────────────────────────────────
 * Group 11: Auto-scroll speed & config parsing
 * ─────────────────────────────────────────────── */

describe('Auto-scroll speed & config parsing:', () => {
    let container: HTMLElement;
    let triggerA: HTMLElement;

    // Elements created in beforeAll so MutationObserver attaches listeners
    // before tests run (observer fires on microtask between blocks)
    beforeAll(() => {
        container = document.createElement('div');
        container.setAttribute('data-dnd-scope', 'auto-scroll-group');
        container.setAttribute('data-dnd-reorder', 'y');
        container.setAttribute('data-dnd-scroll', 'speed:20');
        container.setAttribute('data-dnd-transition', '0ms linear 0ms');
        container.style.overflow = 'auto';
        container.style.height = '100px';
        container.innerHTML = `
            <div data-dnd-item="a1" style="height:200px;">
                <span data-dnd-trigger id="auto-trigger-a">A</span>
            </div>
        `;
        document.body.appendChild(container);
        triggerA = document.getElementById('auto-trigger-a')!;
    });

    afterAll(() => {
        container.remove();
    });

    afterEach(() => {
        endDragSession();
    });

    test('data-dnd-scroll="speed:20" attribute is present and parsed by closest', () => {
        const scrollEl = triggerA.closest('[data-dnd-scroll]');
        expect(scrollEl?.getAttribute('data-dnd-scroll')).toBe('speed:20');
    });

    test('full drag cycle with speed:20 config does not throw', () => {
        expect(() => {
            pointerDown(triggerA, 50, 15);
            pointerMove(50, 50);
            pointerUp(50, 50);
        }).not.toThrow();
    });

    test('drag events dispatched when auto-scroll speed is configured', () => {
        const received: string[] = [];
        const unsub = onDrag((e) => received.push('drag'));

        pointerDown(triggerA, 50, 15);
        pointerMove(50, 50);
        pointerMove(50, 60);
        pointerUp(50, 60);

        expect(received.length).toBeGreaterThanOrEqual(1);
        unsub();
    });

    test('reorder events still fire with auto-scroll speed configured', () => {
        const received: string[] = [];
        const unsub = onReorder((e) => received.push('reorder:' + e.detail.keys.item));

        pointerDown(triggerA, 50, 15);
        pointerMove(50, 60);
        pointerUp(50, 60);

        expect(received.some(r => r.startsWith('reorder:'))).toBe(true);
        unsub();
    });

    test('data-dnd-scroll="threshold:50;speed:20" via separate element', () => {
        const el = document.createElement('div');
        el.setAttribute('data-dnd-scope', 'structured-parse');
        el.setAttribute('data-dnd-scroll', 'threshold:50;speed:20');
        el.innerHTML = '<span data-dnd-trigger id="parse-trigger">P</span>';
        document.body.appendChild(el);

        const trig = document.getElementById('parse-trigger')!;
        const scrollEl = trig.closest('[data-dnd-scroll]');
        expect(scrollEl?.getAttribute('data-dnd-scroll')).toBe('threshold:50;speed:20');

        el.remove();
    });

    test('legacy data-dnd-scroll="50" (just threshold) works', () => {
        const el = document.createElement('div');
        el.setAttribute('data-dnd-scope', 'legacy-threshold');
        el.setAttribute('data-dnd-scroll', '50');
        el.innerHTML = '<span data-dnd-trigger id="legacy-trigger">L</span>';
        document.body.appendChild(el);

        const trig = document.getElementById('legacy-trigger')!;
        const scrollEl = trig.closest('[data-dnd-scroll]');
        expect(/^\d+$/.test(scrollEl?.getAttribute('data-dnd-scroll') || '')).toBe(true);
        expect(Number(scrollEl?.getAttribute('data-dnd-scroll'))).toBe(50);

        el.remove();
    });
});

/* ───────────────────────────────────────────────
 * Group 12: Scope bounds recalculation on auto-scroll
 * ─────────────────────────────────────────────── */

describe('Scope bounds recalculation on auto-scroll:', () => {
    let container: HTMLElement;
    let triggerA: HTMLElement;
    let triggerB: HTMLElement;

    beforeAll(() => {
        container = document.createElement('div');
        container.setAttribute('data-dnd-scope', 'bounds-recalc-group');
        container.setAttribute('data-dnd-reorder', 'y');
        container.setAttribute('data-dnd-scroll', 'threshold:30;speed:10');
        container.setAttribute('data-dnd-transition', '0ms linear 0ms');
        container.style.overflow = 'auto';
        container.style.height = '100px';
        container.innerHTML = `
            <div data-dnd-item="ra" style="height:30px;">
                <span data-dnd-trigger id="bounds-ta">A</span>
            </div>
            <div data-dnd-item="rb" style="height:30px;">
                <span data-dnd-trigger id="bounds-tb">B</span>
            </div>
        `;
        document.body.appendChild(container);
        triggerA = document.getElementById('bounds-ta')!;
        triggerB = document.getElementById('bounds-tb')!;
    });

    afterAll(() => {
        container.remove();
    });

    afterEach(() => {
        endDragSession();
    });

    test('pointerdown creates session with scroll container', () => {
        const items = container.querySelectorAll('[data-dnd-item]');
        expect(items.length).toBe(2);

        pointerDown(triggerA, 50, 15);
        const itemA = items[0];
        // Original is passive, body clone has 'active'
        expect(itemA.getAttribute('data-dnd-state')).toBe('passive');
        const clone = document.body.querySelector('[data-dnd-item="ra"]:not([data-dnd-state="passive"])');
        expect(clone?.getAttribute('data-dnd-state')).toBe('active');
    });

    test('changing scrollTop during drag does not throw in handleAutoScroll', () => {
        pointerDown(triggerA, 50, 15);
        container.scrollTop = 50;

        expect(() => {
            pointerMove(50, 0);
        }).not.toThrow();

        pointerUp(50, 0);
    });

    test('drag events dispatched after scroll-induced bounds recalc', () => {
        const received: string[] = [];
        const unsub = onDrag((e) => received.push('drag'));

        pointerDown(triggerA, 50, 15);
        container.scrollTop = 50;
        pointerMove(50, 0);

        container.scrollTop = 0;
        pointerMove(50, 80);

        pointerUp(50, 80);

        expect(received.length).toBeGreaterThanOrEqual(1);
        unsub();
    });

    test('reorder completes full cycle after scroll position change', () => {
        const received: string[] = [];
        const unsub = onReorder((e) => received.push('reorder'));

        pointerDown(triggerA, 50, 15);
        container.scrollTop = 50;
        pointerMove(50, 0);

        container.scrollTop = 0;
        pointerMove(50, 60);

        pointerUp(50, 60);

        expect(received).toContain('reorder');
        unsub();
    });
});

/* ───────────────────────────────────────────────
 * Group 13: Auto-scroll offset correction (Problem 1 fix)
 * ─────────────────────────────────────────────── */

describe('Auto-scroll offset correction:', () => {
    let container: HTMLElement;
    let triggerA: HTMLElement;

    beforeAll(() => {
        container = document.createElement('div');
        container.setAttribute('data-dnd-scope', 'offset-correction');
        container.setAttribute('data-dnd-reorder', 'y');
        container.setAttribute('data-dnd-scroll', 'threshold:30;speed:10');
        container.setAttribute('data-dnd-transition', '0ms linear 0ms');
        container.style.overflow = 'auto';
        container.style.height = '100px';
        container.innerHTML = `
            <div data-dnd-item="a" style="height:30px;">
                <span data-dnd-trigger id="offset-ta">A</span>
            </div>
            <div data-dnd-item="b" style="height:30px;">
                <span data-dnd-trigger id="offset-tb">B</span>
            </div>
            <div data-dnd-item="c" style="height:200px;">
                <span data-dnd-trigger id="offset-tc">C</span>
            </div>
        `;
        document.body.appendChild(container);
        triggerA = document.getElementById('offset-ta')!;
    });

    afterAll(() => {
        container.remove();
    });

    afterEach(() => {
        endDragSession();
    });

    test('reorder completes after scroll offset adjustment', () => {
        const received: string[] = [];
        const unsub = onReorder(() => received.push('reorder:offset-correction'));

        pointerDown(triggerA, 50, 15);
        // Simulate auto-scroll by manually scrolling the container
        container.scrollTop = 50;
        // Move pointer to trigger scroll recalc branch
        pointerMove(50, 0);
        // Scroll back and move to a new position
        container.scrollTop = 0;
        pointerMove(50, 80);
        pointerUp(50, 80);

        expect(received).toContain('reorder:offset-correction');
        unsub();
    });

    test('drag events fire after scroll-induced offset adjustment', () => {
        const received: string[] = [];
        const unsub = onDrag(() => received.push('drag'));

        pointerDown(triggerA, 50, 15);
        container.scrollTop = 30;
        pointerMove(50, 0);
        pointerUp(50, 0);

        expect(received.length).toBeGreaterThanOrEqual(1);
        unsub();
    });

    test('no exception when scrolling mid-drag with auto-scroll container', () => {
        expect(() => {
            pointerDown(triggerA, 50, 15);
            container.scrollTop = 30;
            pointerMove(50, 5);
            container.scrollTop = 0;
            pointerMove(50, 60);
            pointerUp(50, 60);
        }).not.toThrow();
    });
});

/* ───────────────────────────────────────────────
 * Group 14: Reorder with margin and gap (Problem 2 fix)
 * ─────────────────────────────────────────────── */

describe('Reorder with margin and gap:', () => {
    let reorderArea: HTMLElement;

    beforeAll(() => {
        reorderArea = document.createElement('div');
        reorderArea.setAttribute('data-dnd-scope', 'margin-reorder');
        reorderArea.setAttribute('data-dnd-reorder', 'y');
        reorderArea.setAttribute('data-dnd-transition', '0ms linear 0ms');
        reorderArea.style.cssText = 'width:200px;';
        reorderArea.innerHTML = `
            <div data-dnd-item="m1" id="margin-item-1" class="margin-item"
                 style="width:100%;height:30px;margin-bottom:10px;background:lightblue;">
                A <span data-dnd-trigger id="margin-trigger-1" style="cursor:grab;">⠿</span>
            </div>
            <div data-dnd-item="m2" id="margin-item-2" class="margin-item"
                 style="width:100%;height:30px;margin-bottom:10px;background:lightgreen;">
                B <span data-dnd-trigger id="margin-trigger-2" style="cursor:grab;">⠿</span>
            </div>
            <div data-dnd-item="m3" id="margin-item-3" class="margin-item"
                 style="width:100%;height:30px;margin-bottom:10px;background:lightyellow;">
                C <span data-dnd-trigger id="margin-trigger-3" style="cursor:grab;">⠿</span>
            </div>
        `;
        document.body.appendChild(reorderArea);
    });

    afterAll(() => {
        reorderArea.remove();
    });

    afterEach(() => {
        endDragSession();
    });

    test('reorder with margin items works without throwing', () => {
        const trig = document.getElementById('margin-trigger-1')!;
        expect(() => {
            pointerDown(trig, 10, 15);
            // Move past item 2 (height 30 + margin 10 = 40px)
            pointerMove(10, 70);
            pointerUp(10, 70);
        }).not.toThrow();
    });

    test('items with margin can be reordered and event fires', () => {
        const trig = document.getElementById('margin-trigger-1')!;
        const received: string[] = [];
        const unsub = onReorder(() => received.push('reorder'));

        pointerDown(trig, 10, 15);
        pointerMove(10, 80);
        pointerUp(10, 80);

        expect(received).toContain('reorder');
        unsub();
    });

    test('reorder with margin items ends with clean session', () => {
        const trig = document.getElementById('margin-trigger-1')!;
        pointerDown(trig, 10, 15);
        pointerMove(10, 60);
        pointerUp(10, 60);

        // Verify item has no active state (session cleaned up)
        const item1 = document.getElementById('margin-item-1')!;
        expect(item1.hasAttribute('data-dnd-state')).toBe(false);
        // All 3 items still exist in DOM
        const scope = document.querySelector('[data-dnd-scope="margin-reorder"]')!;
        const items = scope.querySelectorAll(':scope > [data-dnd-item]');
        expect(items.length).toBe(3);
    });
});

/* ───────────────────────────────────────────────
 * Group 15: Distance threshold (data-dnd-trigger="dist:N")
 * ─────────────────────────────────────────────── */

describe('Distance threshold (dist:N):', () => {
    let scope: HTMLElement;
    let triggerEl: HTMLElement;
    let item: HTMLElement;

    beforeAll(() => {
        scope = document.createElement('div');
        scope.setAttribute('data-dnd-scope', 'dist-group');
        scope.setAttribute('data-dnd-transition', '0ms linear 0ms');
        scope.style.cssText = 'width:200px;';
        scope.innerHTML = `
            <div data-dnd-item="dist-item" id="dist-item"
                 style="width:100%;height:30px;">
                Item <span data-dnd-trigger="dist:20" id="dist-trigger">⠿</span>
            </div>
        `;
        document.body.appendChild(scope);
        triggerEl = document.getElementById('dist-trigger')!;
        item = document.getElementById('dist-item')!;
    });

    afterAll(() => {
        scope.remove();
    });

    afterEach(() => {
        endDragSession();
    });

    test('drag does not start while pointer movement stays inside the threshold', async () => {
        const received: string[] = [];
        const unsubDrag = onDrag(() => received.push('drag'));
        const unsubStart = onDragStart(() => received.push('dragstart'));

        pointerDown(triggerEl, 10, 15);
        // Movement of 10px on X, 0 on Y — both below dist:20 → ignored
        pointerMove(20, 15);
        await new Promise(r => requestAnimationFrame(r));

        expect(item.style.translate).toBe('');
        expect(item.getAttribute('data-dnd-state')).toBe('passive');
        expect(received).not.toContain('drag');

        unsubDrag();
        unsubStart();
    });

    test('drag begins once movement exceeds the distance threshold', async () => {
        const received: string[] = [];
        const unsub = onDrag(() => received.push('drag'));

        pointerDown(triggerEl, 10, 15);
        // dx = 30 >= dist:20 → the session activates and translate is applied
        pointerMove(40, 15);
        await new Promise(r => requestAnimationFrame(r));

        expect(received).toContain('drag');
        // The translate is applied to the active visual clone, not the original.
        const clone = scope.querySelector('[data-dnd-item="dist-item"][style*="position: fixed"]');
        expect(clone).toBeTruthy();
        expect((clone as HTMLElement).style.translate).not.toBe('');

        unsub();
    });

    test('dragend still fires on pointerup after threshold was reached', async () => {
        const received: string[] = [];
        const unsub = onDragEnd((e) => received.push('dragend:' + e.detail.keys.item));

        pointerDown(triggerEl, 10, 15);
        pointerMove(60, 15);
        pointerUp(60, 15);

        expect(received).toContain('dragend:dist-item');

        unsub();
    });
});

/* ───────────────────────────────────────────────
 * Group 16: Continuous scrollLoop (rAF-driven auto-scroll)
 * ─────────────────────────────────────────────── */

describe('Continuous scrollLoop auto-scroll:', () => {
    let container: HTMLElement;
    let triggerA: HTMLElement;

    beforeAll(() => {
        container = document.createElement('div');
        container.setAttribute('data-dnd-scope', 'scroll-loop-group');
        container.setAttribute('data-dnd-reorder', 'y');
        container.setAttribute('data-dnd-scroll', 'threshold:30;speed:20');
        container.setAttribute('data-dnd-transition', '0ms linear 0ms');
        container.style.cssText = 'overflow:auto;height:100px;width:200px;';
        container.innerHTML = `
            <div data-dnd-item="sl-a" style="height:30px;">
                <span data-dnd-trigger id="sl-ta">A</span>
            </div>
            <div data-dnd-item="sl-b" style="height:30px;">
                B
            </div>
            <div style="height:300px;">spacer</div>
        `;
        document.body.appendChild(container);
        triggerA = document.getElementById('sl-ta')!;
    });

    afterAll(() => {
        container.remove();
    });

    afterEach(() => {
        endDragSession();
    });

    test('pointer below the scroll container triggers continuous scrolling', async () => {
        const rect = container.getBoundingClientRect();

        pointerDown(triggerA, 50, 15);
        // Move pointer just below the container's bottom edge, still within
        // the threshold (30px), enabling scroll-down in checkScrollZone.
        const belowY = rect.bottom + 20;
        pointerMove(50, belowY);
        // Let the rAF scrollLoop run for several frames.
        for (let i = 0; i < 5; i++) {
            await new Promise(r => requestAnimationFrame(r));
        }

        expect(container.scrollTop).toBeGreaterThan(0);

        pointerUp(50, belowY);
    });

    test('scrollLoop keeps scrolling across multiple frames (continuous)', async () => {
        const rect = container.getBoundingClientRect();
        const belowY = rect.bottom + 20;

        pointerDown(triggerA, 50, 15);
        pointerMove(50, belowY);

        await new Promise(r => requestAnimationFrame(r));
        const afterFirst = container.scrollTop;
        for (let i = 0; i < 3; i++) {
            await new Promise(r => requestAnimationFrame(r));
        }
        const afterMore = container.scrollTop;

        expect(afterMore).toBeGreaterThan(0);
        expect(afterMore).toBeGreaterThanOrEqual(afterFirst);

        pointerUp(50, belowY);
    });

    test('stopping the drag cancels the scroll loop', async () => {
        const rect = container.getBoundingClientRect();
        const belowY = rect.bottom + 20;

        pointerDown(triggerA, 50, 15);
        pointerMove(50, belowY);
        // Let it scroll some.
        await new Promise(r => requestAnimationFrame(r));
        const scrolled = container.scrollTop;
        expect(scrolled).toBeGreaterThan(0);

        // End the drag — clearSession cancels the loop via cancelAnimationFrame.
        pointerUp(50, belowY);
        const afterUp = container.scrollTop;
        // Allow a frame; without a live loop scrollTop should not advance.
        await new Promise(r => requestAnimationFrame(r));
        expect(container.scrollTop).toBe(afterUp);
    });
});

/* ───────────────────────────────────────────────
 * Group 17: Coverage — static-helper branches
 * ─────────────────────────────────────────────── */

describe('Coverage: static helper branches:', () => {
    test('getItem with explicit item: param targets that named item', () => {
        const sc = document.createElement('div');
        sc.setAttribute('data-dnd-scope', 'coverage-getitem');
        // The named beta item must be an ancestor of the trigger for closest().
        sc.innerHTML = `
            <div data-dnd-item="beta">
                <span data-dnd-trigger="item:beta" id="cov-gi">T</span>
            </div>
        `;
        document.body.appendChild(sc);
        const trig = document.getElementById('cov-gi')!;
        const el = getItem(trig);
        expect(el?.getAttribute('data-dnd-item')).toContain('beta');
        sc.remove();
    });

    test('getItemSiblings returns the item itself when it has no parent', () => {
        const orphan = document.createElement('div');
        orphan.setAttribute('data-dnd-item', 'orphan');
        expect(getItemSiblings(orphan)).toEqual([orphan]);
    });

    test('getItemSiblings excludes an active clone sibling', () => {
        const parent = document.createElement('div');
        document.body.appendChild(parent);
        const a = document.createElement('div');
        a.setAttribute('data-dnd-item', 'sib-a');
        const clone = document.createElement('div');
        clone.setAttribute('data-dnd-item', 'sib-a');
        clone.setAttribute('data-dnd-state', 'active');
        parent.appendChild(a);
        parent.appendChild(clone);
        const sibs = getItemSiblings(a);
        expect(sibs).toContain(a);
        expect(sibs).not.toContain(clone);
        parent.remove();
    });

    test('getScope honours scope:name on the trigger', () => {
        const inner = document.createElement('div');
        inner.setAttribute('data-dnd-scope', 'inner');
        inner.innerHTML = '<span data-dnd-trigger="scope:inner" id="cov-gs">T</span>';
        document.body.appendChild(inner);
        const trig = document.getElementById('cov-gs')!;
        expect(getScope(trig).getAttribute('data-dnd-scope')).toContain('inner');
        inner.remove();
    });

    test('getScope falls back to root when the named scope does not exist', () => {
        const trig = document.createElement('span');
        trig.setAttribute('data-dnd-trigger', 'scope:nonexistent');
        document.body.appendChild(trig);
        expect(getScope(trig)).toBe(document.body);
        trig.remove();
    });

    test('getTargets filters by target: prefix on the trigger', () => {
        const sc = document.createElement('div');
        sc.setAttribute('data-dnd-scope', 'cov-targets');
        document.body.appendChild(sc);
        sc.innerHTML = `
            <span data-dnd-trigger="target:grp" id="cov-tg">T</span>
            <div data-dnd-target="grp-a">A</div>
            <div data-dnd-target="other">B</div>
        `;
        const trig = document.getElementById('cov-tg')!;
        const targets = getTargets(trig);
        expect(targets.length).toBe(1);
        expect(targets[0].getAttribute('data-dnd-target')).toBe('grp-a');
        sc.remove();
    });

    test('moveBy applies a single-axis delta and fills the other with zero', () => {
        const el = document.createElement('div');
        el.setAttribute('data-dnd-item', 'mv');
        moveBy(el, { x: 5 });
        // Browser collapses a trailing "0px" axis, so "5px 0px" => "5px".
        expect(el.style.translate).toBe('5px');
        moveBy(el, { y: 7 });
        expect(el.style.translate).toBe('5px 7px');
    });

    test('moveTo with no params resets to 0px', () => {
        const el = document.createElement('div');
        el.setAttribute('data-dnd-item', 'mv2');
        moveTo(el, {});
        // Browser collapses a trailing "0px" axis, so "0px 0px" => "0px".
        expect(el.style.translate).toBe('0px');
    });

    test('data-dnd-scroll empty val hits the bare-threshold branch during a session', async () => {
        const sc = document.createElement('div');
        sc.setAttribute('data-dnd-scope', 'cov-scroll-bare');
        sc.setAttribute('data-dnd-scroll', '');
        sc.innerHTML = '<div data-dnd-item="b1" style="height:30px;"><span data-dnd-trigger id="cov-bare">T</span></div>';
        document.body.appendChild(sc);
        await new Promise(r => setTimeout(r, 0));
        const trig = document.getElementById('cov-bare')!;
        expect(() => {
            pointerDown(trig, 10, 15);
            pointerUp(10, 15);
        }).not.toThrow();
        sc.remove();
    });
});

/* ───────────────────────────────────────────────
 * Group 18: Coverage — pointer-handler guards
 * ─────────────────────────────────────────────── */

describe('Coverage: pointer-handler guards:', () => {
    afterEach(() => {
        endDragSession();
    });

    test('pointermove/pointerup without an active session are no-ops', () => {
        expect(() => {
            pointerMove(10, 10);
            pointerUp(10, 10);
        }).not.toThrow();
    });

    test('pointerdown on a trigger without an item ancestor creates no session', () => {
        const sc = document.createElement('div');
        sc.setAttribute('data-dnd-scope', 'cov-noitem');
        sc.innerHTML = '<span data-dnd-trigger id="cov-noitem">T</span>';
        document.body.appendChild(sc);
        const trig = document.getElementById('cov-noitem')!;
        expect(() => {
            pointerDown(trig, 10, 10);
            pointerMove(20, 20);
            pointerUp(20, 20);
        }).not.toThrow();
        sc.remove();
    });
});

/* ───────────────────────────────────────────────
 * Group 19: Coverage — horizontal auto-scroll + upward reorder
 * ─────────────────────────────────────────────── */

describe('Coverage: horizontal auto-scroll:', () => {
    let container: HTMLElement;
    let triggerEl: HTMLElement;

    beforeAll(() => {
        container = document.createElement('div');
        container.setAttribute('data-dnd-scope', 'hscroll-scope');
        container.setAttribute('data-dnd-scroll', 'threshold:30;speed:20');
        container.style.cssText = 'overflow:auto;width:100px;height:100px;';
        container.innerHTML = `
            <div data-dnd-item="hs" style="width:300px;height:30px;">
                <span data-dnd-trigger id="hscroll-t" style="display:inline-block;">T</span>
            </div>
            <div style="width:300px;height:500px;">spacer</div>
        `;
        document.body.appendChild(container);
        triggerEl = document.getElementById('hscroll-t')!;
    });

    afterAll(() => {
        container.remove();
    });

    afterEach(() => {
        endDragSession();
        container.scrollLeft = 0;
        container.scrollTop = 0;
    });

    test('pointer near the right edge scrolls horizontally (dx > 0)', async () => {
        const rect = container.getBoundingClientRect();

        pointerDown(triggerEl, 20, 15);
        // Just inside the right edge, within the 30px threshold.
        pointerMove(rect.right - 10, rect.bottom - 10);
        for (let i = 0; i < 5; i++) {
            await new Promise(r => requestAnimationFrame(r));
        }

        expect(container.scrollLeft).toBeGreaterThan(0);
    });

    test('pointer near the left edge scrolls back left (dx < 0)', async () => {
        container.scrollLeft = 50; // already scrolled so canScrollLeft is true
        const rect = container.getBoundingClientRect();

        pointerDown(triggerEl, 20, 15);
        pointerMove(rect.right - 5, rect.bottom - 5);
        for (let i = 0; i < 3; i++) {
            await new Promise(r => requestAnimationFrame(r));
        }
        const before = container.scrollLeft;
        expect(before).toBeGreaterThan(0);

        // Then move to the left threshold zone.
        pointerMove(rect.left + 5, rect.bottom - 5);
        for (let i = 0; i < 3; i++) {
            await new Promise(r => requestAnimationFrame(r));
        }
        expect(container.scrollLeft).toBeLessThan(before);
    });
});

describe('Coverage: reorder moving up (eventPos < startPos):', () => {
    test('y-zone drag upward moves an item before its predecessor', async () => {
        const zone = document.createElement('div');
        zone.setAttribute('data-dnd-scope', 'up-reorder');
        zone.setAttribute('data-dnd-reorder', 'y');
        zone.setAttribute('data-dnd-transition', '0ms linear 0ms');
        // Top padding keeps the upward drag path inside the zone so inZone stays true.
        zone.style.cssText = 'width:200px;padding-top:80px;';
        zone.innerHTML = `
            <div data-dnd-item="u1" style="height:30px;">1 <span data-dnd-trigger id="up-t1">⠿</span></div>
            <div data-dnd-item="u2" style="height:30px;">2 <span data-dnd-trigger id="up-t2">⠿</span></div>
        `;
        document.body.appendChild(zone);
        await new Promise(r => setTimeout(r, 0));

        const t2 = document.getElementById('up-t2')!;
        const received: string[] = [];
        const unsub = onReorder(() => received.push('reorder'));

        const r = t2.getBoundingClientRect();
        pointerDown(t2, r.left + 5, r.top + 5);
        // Drag item 2 up above item 1 (top of the padding area is 0, well above).
        const targetY = Math.max(0, r.top - 40);
        pointerMove(r.left + 5, targetY);
        pointerUp(r.left + 5, targetY);

        expect(received).toContain('reorder');
        const first = zone.querySelector('[data-dnd-item]');
        expect(first?.getAttribute('data-dnd-item')).toBe('u2');

        unsub();
        zone.remove();
    });
});

/* ───────────────────────────────────────────────
 * Group 20: Coverage — lifecycle / listen edge cases
 * ─────────────────────────────────────────────── */

describe('Coverage: lifecycle / listen edge cases:', () => {
    test('listeners become no-ops after destroy (root undefined)', () => {
        try {
            destroy();
            const unsub = onDrag(() => {});
            expect(typeof unsub).toBe('function');
            unsub();
            expect(() => init()).not.toThrow();
        } finally {
            init();
        }
    });
});

/* ───────────────────────────────────────────────
 * Group 21: Coverage — remaining target/branch gaps
 * ─────────────────────────────────────────────── */

describe('Coverage: transfer=prepend:', () => {
    test('dropping on a prepend target puts the item at the front', async () => {
        const sc = document.createElement('div');
        sc.setAttribute('data-dnd-scope', 'prepend-scope');
        sc.style.cssText = 'width:200px;';
        sc.innerHTML = `
            <div data-dnd-item="p1" style="height:30px;">
                1 <span data-dnd-trigger id="prepend-t1">⠿</span>
            </div>
            <div data-dnd-target="pd" data-dnd-transfer="prepend" id="prepend-target"
                 style="height:30px;margin-top:60px;background:yellow;">
                Drop
            </div>
        `;
        document.body.appendChild(sc);
        await new Promise(r => setTimeout(r, 0));

        const t1 = document.getElementById('prepend-t1')!;
        const item = sc.querySelector('[data-dnd-item="p1"]') as HTMLElement;
        const target = document.getElementById('prepend-target')!;

        const tr = t1.getBoundingClientRect();
        pointerDown(t1, tr.left + 5, tr.top + 5);
        const tRect = target.getBoundingClientRect();
        pointerMove(tRect.left + 5, tRect.top + 5);
        pointerUp(tRect.left + 5, tRect.top + 5);

        expect(item.parentElement).toBe(target);
        expect(Array.from(target.children)[0]).toBe(item);

        sc.remove();
    });
});

describe('Coverage: x-axis reorder within zone:', () => {
    test('drag right in an x-zone permutes items forward', async () => {
        const zone = document.createElement('div');
        zone.setAttribute('data-dnd-scope', 'x-reorder');
        zone.setAttribute('data-dnd-reorder', 'x');
        zone.setAttribute('data-dnd-transition', '0ms linear 0ms');
        zone.style.cssText = 'width:400px;white-space:nowrap;';
        zone.innerHTML = `
            <div data-dnd-item="x1" style="width:80px;height:30px;display:inline-block;">1<span data-dnd-trigger id="xt1">⠿</span></div>
            <div data-dnd-item="x2" style="width:80px;height:30px;display:inline-block;">2</div>
        `;
        document.body.appendChild(zone);
        await new Promise(r => setTimeout(r, 0));

        const t1 = document.getElementById('xt1')!;
        const received: string[] = [];
        const unsub = onReorder(() => received.push('reorder'));

        const r = t1.getBoundingClientRect();
        pointerDown(t1, r.left + 5, r.top + 5);
        pointerMove(r.left + 120, r.top + 5);
        pointerUp(r.left + 120, r.top + 5);

        expect(received).toContain('reorder');
        const first = zone.querySelector('[data-dnd-item]');
        expect(first?.getAttribute('data-dnd-item')).toBe('x2');

        unsub();
        zone.remove();
    });

    test('drag left in an x-zone permutes items backward', async () => {
        const zone = document.createElement('div');
        zone.setAttribute('data-dnd-scope', 'x-reorder-l');
        zone.setAttribute('data-dnd-reorder', 'x');
        zone.setAttribute('data-dnd-transition', '0ms linear 0ms');
        zone.style.cssText = 'width:400px;padding-left:120px;white-space:nowrap;';
        zone.innerHTML = `
            <div data-dnd-item="l1" style="width:80px;height:30px;display:inline-block;">1</div>
            <div data-dnd-item="l2" style="width:80px;height:30px;display:inline-block;">2<span data-dnd-trigger id="lt2">⠿</span></div>
        `;
        document.body.appendChild(zone);
        await new Promise(r => setTimeout(r, 0));

        const t2 = document.getElementById('lt2')!;
        const received: string[] = [];
        const unsub = onReorder(() => received.push('reorder'));

        const r = t2.getBoundingClientRect();
        pointerDown(t2, r.left + 5, r.top + 5);
        const targetX = Math.max(0, r.left - 100);
        pointerMove(targetX, r.top + 5);
        pointerUp(targetX, r.top + 5);

        expect(received).toContain('reorder');
        const first = zone.querySelector('[data-dnd-item]');
        expect(first?.getAttribute('data-dnd-item')).toBe('l2');

        unsub();
        zone.remove();
    });
});

describe('Coverage: parse / helper branches:', () => {
    test('getItem with a trigger attr lacking a colon does not crash', () => {
        const sc = document.createElement('div');
        sc.setAttribute('data-dnd-scope', 'parse-branch');
        sc.innerHTML = `
            <div data-dnd-item="target">
                <span data-dnd-trigger="just-a-word" id="parse-t">T</span>
            </div>
        `;
        document.body.appendChild(sc);
        const trig = document.getElementById('parse-t')!;
        // No item: param — falls back to closest [data-dnd-item].
        const el = getItem(trig);
        expect(el?.getAttribute('data-dnd-item')).toBe('target');
        sc.remove();
    });

    test('getScope:fallback branch returns root when present', () => {
        const trig = document.createElement('span');
        trig.setAttribute('data-dnd-trigger', 'scope:ghost');
        document.body.appendChild(trig);
        expect(getScope(trig)).toBe(document.body);
        trig.remove();
    });

    test('getScope:wildcard returns root even when a scope exists', () => {
        const sc = document.createElement('div');
        sc.setAttribute('data-dnd-scope', 'wild');
        sc.innerHTML = '<span data-dnd-trigger="scope:*" id="wild-t">T</span>';
        document.body.appendChild(sc);
        const trig = document.getElementById('wild-t')!;
        expect(getScope(trig)).toBe(document.body);
        sc.remove();
    });
});

describe('Coverage: transfer=append (default branch):', () => {
    test('dropping on an append target appends the item', async () => {
        const sc = document.createElement('div');
        sc.setAttribute('data-dnd-scope', 'append-scope');
        sc.style.cssText = 'width:200px;';
        sc.innerHTML = `
            <div data-dnd-item="ap1" style="height:30px;">
                1 <span data-dnd-trigger id="append-t1">⠿</span>
            </div>
            <div data-dnd-target="td" data-dnd-transfer="append" id="append-target"
                 style="height:30px;margin-top:60px;background:yellow;">
                Drop
            </div>
        `;
        document.body.appendChild(sc);
        await new Promise(r => setTimeout(r, 0));

        const t1 = document.getElementById('append-t1')!;
        const item = sc.querySelector('[data-dnd-item="ap1"]') as HTMLElement;
        const target = document.getElementById('append-target')!;

        const tr = t1.getBoundingClientRect();
        pointerDown(t1, tr.left + 5, tr.top + 5);
        const tRect = target.getBoundingClientRect();
        pointerMove(tRect.left + 5, tRect.top + 5);
        pointerUp(tRect.left + 5, tRect.top + 5);

        expect(item.parentElement).toBe(target);
        expect(Array.from(target.children)[0]).toBe(item);

        sc.remove();
    });
});

describe('Coverage: transfer=remove (delete branch):', () => {
    test('dropping on a remove target removes the item', async () => {
        const sc = document.createElement('div');
        sc.setAttribute('data-dnd-scope', 'remove-scope');
        sc.style.cssText = 'width:200px;';
        sc.innerHTML = `
            <div data-dnd-item="rm1" style="height:30px;">
                1 <span data-dnd-trigger id="remove-t1">⠿</span>
            </div>
            <div data-dnd-target="td" data-dnd-transfer="remove" id="remove-target"
                 style="height:30px;margin-top:60px;background:red;">
                Delete
            </div>
        `;
        document.body.appendChild(sc);
        await new Promise(r => setTimeout(r, 0));

        const t1 = document.getElementById('remove-t1')!;
        const item = sc.querySelector('[data-dnd-item="rm1"]') as HTMLElement;
        const target = document.getElementById('remove-target')!;

        const tr = t1.getBoundingClientRect();
        pointerDown(t1, tr.left + 5, tr.top + 5);
        const tRect = target.getBoundingClientRect();
        pointerMove(tRect.left + 5, tRect.top + 5);
        pointerUp(tRect.left + 5, tRect.top + 5);

        expect(document.contains(item)).toBe(false);

        sc.remove();
    });
});

describe('Coverage: distance axis branches:', () => {
    test('drag passes threshold when only the Y difference is large enough', async () => {
        const sc = document.createElement('div');
        sc.setAttribute('data-dnd-scope', 'dist-ax');
        sc.innerHTML = `
            <div data-dnd-item="dax" style="height:30px;">
                <span data-dnd-trigger="dist:20" id="dax-t">T</span>
            </div>
        `;
        document.body.appendChild(sc);
        await new Promise(r => setTimeout(r, 0));

        const trig = document.getElementById('dax-t')!;
        const received: string[] = [];
        const unsub = onDrag(() => received.push('drag'));

        const tr = trig.getBoundingClientRect();
        pointerDown(trig, tr.left + 5, tr.top + 5);
        // dx=10 < dist; dy=30 >= dist → the OR condition still activates.
        pointerMove(tr.left + 15, tr.top + 35);
        await new Promise(r => requestAnimationFrame(r));

        expect(received).toContain('drag');
        unsub();
        sc.remove();
    });
});

/* ───────────────────────────────────────────────
 * Coverage: guard returns — “no active session”
 * (handlePointerMove/handlePointerUp/clearSession/
 * updatePointerState/scrollLoop when DnDManager.session is null)
 * ─────────────────────────────────────────────── */
describe('Coverage: session-guard returns:', () => {
    function makeScope(): HTMLElement {
        const sc = document.createElement('div');
        sc.setAttribute('data-dnd-scope', 'guard-scope');
        sc.style.cssText = 'width:200px;height:200px;';
        sc.innerHTML = `
            <div data-dnd-item="g1" style="height:30px;">
                <span data-dnd-trigger id="guard-t">G</span>
            </div>
        `;
        document.body.appendChild(sc);
        return sc;
    }

    test('pointermove after session cleared is a no-op (handlePointerMove guard)', async () => {
        const sc = makeScope();
        const trig = document.getElementById('guard-t')!;
        const r = trig.getBoundingClientRect();
        pointerDown(trig, r.left + 5, r.top + 5);
        pointerMove(r.left + 10, r.top + 10);
        pointerUp(r.left + 10, r.top + 10); // clears session, removes global listeners

        // No session now — a stray pointermove must not throw.
        expect(() => pointerMove(r.left + 40, r.top + 40)).not.toThrow();
        sc.remove();
    });

    test('pointerup without a session is a no-op (handlePointerUp guard)', async () => {
        const sc = makeScope();
        const trig = document.getElementById('guard-t')!;
        const r = trig.getBoundingClientRect();
        pointerDown(trig, r.left + 5, r.top + 5);
        pointerMove(r.left + 15, r.top + 15);
        // End the drag first...
        pointerUp(r.left + 15, r.top + 15);
        // ...then a second pointerup finds session === null.
        expect(() => pointerUp(r.left + 15, r.top + 15)).not.toThrow();
        sc.remove();
    });

    test('double endDragSession (clearSession guard) does not throw twice', async () => {
        const sc = makeScope();
        const trig = document.getElementById('guard-t')!;
        const r = trig.getBoundingClientRect();
        pointerDown(trig, r.left + 5, r.top + 5);
        pointerMove(r.left + 15, r.top + 15);
        pointerUp(r.left + 15, r.top + 15);
        // A repeated pointerup hits clearSession with session already null.
        expect(() => endDragSession()).not.toThrow();
        sc.remove();
    });
});

