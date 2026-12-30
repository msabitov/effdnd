/**
 * Global build tests
 *
 * `effdnd/global` installs a facade of functions on `globalThis`
 */
import { describe, expect, test, vi } from 'vitest';

const FUNCTIONS = [
    // manager controls
    'sleep',
    'wakeup',
    'isSleeping',
    // attrs
    'triggerAttrs',
    'targetAttrs',
    'itemAttrs',
    'scopeAttrs',
    'disabledAttrs',
    'itemParams',
    'scopeParams',
    'triggerParams',
    'targetParams',
    // actors
    'getItem',
    'getScope',
    'getTargets',
    'getItemPeers',
    'isDisabled',
    // actions
    'moveBy',
    'moveTo',
    'reset',
    // events
    'onDragStart',
    'onDrag',
    'onDragEnter',
    'onDragLeave',
    'onDrop',
    'onDragEnd',
];

describe('Global build:', () => {
    test('installs a facade of functions on globalThis', async () => {
        await import('../../src/global');

        const api = globalThis.effdnd;
        expect(api).toBeDefined();
        for (const name of FUNCTIONS) {
            expect(typeof api?.[name as keyof typeof api]).toBe('function');
        }
    });

    test('does not overwrite an existing global', async () => {
        const existing = { marker: true };
        (globalThis as unknown as Record<string, unknown>).effdnd = existing;

        vi.resetModules();
        await import('../../src/global');

        expect(globalThis.effdnd).toBe(existing);
    });
});
