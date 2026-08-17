/**
 * SSR tests — simulate a real server environment
 */
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import * as DnD from './index';

// Snapshot the real browser `document` (used to build nodes in the
// root-less assertions below).
const _document = globalThis.document;

// Holds the fresh (root-less) module instance.
let SSR: any;

/**
 * Simulate a server environment. `document` is a non-configurable global in
 * Chromium, so instead of redefining it we shadow the inherited `body`
 * getter with an own property whose value is `undefined`. `init()` reads
 * `globalThis.document?.body`, so this drives root to `undefined` exactly as
 * on a server.
 */
function stubDocumentAway() {
    Object.defineProperty(document, 'body', {
        configurable: true,
        value: undefined,
        writable: true,
    });
}

/** Restore the original `body` getter (removes the own property). */
function restoreDocument() {
    delete (document as any).body;
}

describe('SSR (document is undefined at import time):', () => {
    beforeAll(async () => {
        stubDocumentAway();
        // Fresh module instance — its top-level init() runs with document
        // undefined, hitting the root-less guard branches.
        SSR = await import(/* @vite-ignore */ './index?ssr' as any);
    });

    afterAll(() => {
        restoreDocument();
    });

    test('module import with undefined document leaves a root-less manager', () => {
        // import succeeded without throwing, init() ran safely
        expect(SSR).toBeDefined();
        expect(typeof SSR.init).toBe('function');
    });

    test('init() is a safe no-op (root is still undefined)', () => {
        expect(() => SSR.init()).not.toThrow();
        expect(() => SSR.init()).not.toThrow();
    });

    test('destroy() is a safe no-op without a root', () => {
        expect(() => SSR.destroy()).not.toThrow();
    });

    test('event listeners return a no-op unsubscribe when there is no root', () => {
        const unsubDrag = SSR.onDrag(() => {});
        expect(typeof unsubDrag).toBe('function');
        expect(() => unsubDrag()).not.toThrow();

        const unsubDrop = SSR.onDrop(() => {});
        expect(() => unsubDrop()).not.toThrow();

        const unsubReorder = SSR.onReorder(() => {});
        expect(() => unsubReorder()).not.toThrow();
    });

    test('getScope falls back to the trigger for scope:* when root is undefined', () => {
        // Build the node against the real document then detach it.
        const el = _document!.createElement('div');
        el.setAttribute('data-dnd-trigger', 'scope:*');

        // `DnDManager.root ? root : trigger` — root is undefined, returns trigger
        expect(SSR.getScope(el)).toBe(el);
    });

    test('getScope falls back to the trigger when the named scope is missing', () => {
        const el = _document!.createElement('div');
        el.setAttribute('data-dnd-trigger', 'scope:missing-zone');

        // closest(...) is null (detached node), then `(root ? root : trigger)`
        // with root undefined → returns the trigger itself.
        expect(SSR.getScope(el)).toBe(el);
    });
});