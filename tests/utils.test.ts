/**
 * Public utility helpers
 */
import { afterEach, describe, expect, test } from 'vitest';
import type { ItemParams, ScopeParams, TargetParams, TriggerParams } from '../src/types';
import type { AttrObject } from '../src/utils';
import { ACTIONS, ATTRS } from '../src/constants';
import {
    disabledAttrs,
    getItem,
    getScope,
    itemAttrs,
    itemParams,
    scopeAttrs,
    scopeParams,
    targetAttrs,
    targetParams,
    triggerAttrs,
    triggerParams,
} from '../src/utils';

/* ── Fixtures ── */

const ITEM_PARAMS: ItemParams = { name: 'card-1' };
const SCOPE_PARAMS: ScopeParams = { name: 'board' };
const TRIGGER_PARAMS: TriggerParams = {
    item: 'card-1',
    scope: 'board',
    target: ['trash', 'archive'],
    axis: 'y',
};
const APPEND_PARAMS: TargetParams = { action: ACTIONS.APPEND, name: 'trash' };
const REORDER_PARAMS: TargetParams = { action: ACTIONS.REORDER, axis: 'x' };

const createNode = (attrs: Record<string, string> = {}): HTMLElement => {
    const node = document.createElement('div');
    for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
    return node;
};

const mount = (attr: AttrObject): HTMLElement => createNode({ ...attr });
const createTree = (): {
    scope: HTMLElement;
    item: HTMLElement;
    trigger: HTMLElement;
} => {
    const scope = mount(scopeAttrs(SCOPE_PARAMS));
    const item = mount(itemAttrs(ITEM_PARAMS));
    const trigger = mount(triggerAttrs(TRIGGER_PARAMS));
    item.appendChild(trigger);
    scope.appendChild(item);
    document.body.appendChild(scope);
    return { scope, item, trigger };
};

describe('Public utils', () => {
    afterEach(() => {
        document.body.innerHTML = '';
    });

    describe('Item', () => {
        test('writes name:value', () => {
            expect(itemAttrs(ITEM_PARAMS)).toEqual({ [ATTRS.ITEM]: 'name:card-1' });
        });

        test('writes an empty value when anonymous', () => {
            expect(itemAttrs()).toEqual({ [ATTRS.ITEM]: '' });
        });

        test('reads name', () => {
            expect(itemParams(mount(itemAttrs(ITEM_PARAMS)))).toEqual(ITEM_PARAMS);
        });

        test('reads an anonymous item as undefined', () => {
            expect(itemParams(mount(itemAttrs()))).toEqual({ name: undefined });
        });

        test('ignores a bare value', () => {
            expect(itemParams(createNode({ [ATTRS.ITEM]: 'card-1' })))
                .toEqual({ name: undefined });
        });

        test('ignores a missing attribute', () => {
            expect(itemParams(createNode())).toEqual({ name: undefined });
        });
    });

    describe('Scope', () => {
        test('writes name:value', () => {
            expect(scopeAttrs(SCOPE_PARAMS)).toEqual({ [ATTRS.SCOPE]: 'name:board' });
        });

        test('writes an empty value when anonymous', () => {
            expect(scopeAttrs()).toEqual({ [ATTRS.SCOPE]: '' });
        });

        test('reads name', () => {
            expect(scopeParams(mount(scopeAttrs(SCOPE_PARAMS)))).toEqual(SCOPE_PARAMS);
        });

        test('ignores a bare value', () => {
            expect(scopeParams(createNode({ [ATTRS.SCOPE]: 'board' })))
                .toEqual({ name: undefined });
        });

        test('ignores a missing attribute', () => {
            expect(scopeParams(createNode())).toEqual({ name: undefined });
        });
    });

    describe('Trigger', () => {
        test('writes params', () => {
            expect(`${triggerAttrs(TRIGGER_PARAMS)}`)
                .toBe('item:card-1;scope:board;target:trash,archive;axis:y');
        });

        test('reads params', () => {
            expect(triggerParams(mount(triggerAttrs(TRIGGER_PARAMS))))
                .toEqual(TRIGGER_PARAMS);
        });

        test('drops an unknown axis', () => {
            expect(triggerParams(createNode({ [ATTRS.TRIGGER]: 'axis:z' })).axis)
                .toBeUndefined();
        });

        test('treats an empty list as no filter', () => {
            expect(triggerParams(createNode({ [ATTRS.TRIGGER]: 'target:' })).target)
                .toBeUndefined();
        });
    });

    describe('Target', () => {
        test('writes params', () => {
            expect(`${targetAttrs(APPEND_PARAMS)}`).toBe('action:append;name:trash');
            expect(`${targetAttrs(REORDER_PARAMS)}`).toBe('action:reorder;axis:x');
        });

        test('reads params', () => {
            expect(targetParams(mount(targetAttrs(APPEND_PARAMS)))).toEqual(APPEND_PARAMS);
            expect(targetParams(mount(targetAttrs(REORDER_PARAMS)))).toEqual(REORDER_PARAMS);
        });

        test('drops an unknown action', () => {
            expect(targetParams(createNode({ [ATTRS.TARGET]: 'action:reorder-y' })))
                .toEqual({ action: undefined, name: undefined });
        });
    });

    describe('Disabled', () => {
        test('writes a bare marker', () => {
            expect(disabledAttrs()).toEqual({ [ATTRS.DISABLED]: '' });
        });

        test('a disabled trigger resolves no actors', () => {
            const { trigger } = createTree();

            trigger.setAttribute(ATTRS.DISABLED, '');

            expect(getItem(trigger)).toBeNull();
            expect(getScope(trigger)).toBeNull();
        });

        test('a disabled ancestor disables the trigger', () => {
            const { item, trigger } = createTree();

            item.setAttribute(ATTRS.DISABLED, '');

            expect(getItem(trigger)).toBeNull();
            expect(getScope(trigger)).toBeNull();
        });
    });

    describe('Resolution', () => {
        test('resolves the item and the scope by the trigger', () => {
            const { scope, item, trigger } = createTree();

            expect(getItem(trigger)).toBe(item);
            expect(getScope(trigger)).toBe(scope);
        });

        test('returns null for a missing trigger', () => {
            expect(getItem(null)).toBeNull();
            expect(getScope(null)).toBeNull();
        });
    });
});
