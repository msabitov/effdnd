/**
 * Server-side tests
 *
 * In a Node environment there is no `document`, so the manager is never
 * created: every entry point must degrade to a safe no-op.
 */
import { describe, expect, test } from 'vitest';
import { isSleeping, sleep, wakeup } from '../../src/index';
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
} from '../../src/utils';

describe('Server-side tests:', () => {
    test('event listeners return a no-op unsubscribe when there is no document', () => {
        const subscribers = [
            onDrag,
            onDragStart,
            onDragEnd,
            onDrop,
            onDragEnter,
            onDragLeave,
        ];
        for (const subscribe of subscribers) {
            const unsubscribe = subscribe(() => {});
            expect(typeof unsubscribe).toBe('function');
            expect(() => unsubscribe()).not.toThrow();
        }
    });

    test('actor helpers degrade gracefully without a document', () => {
        const element = { closest: () => null } as unknown as HTMLElement;

        expect(getItem(element)).toBeNull();
        expect(getScope(element)).toBe(element);
        expect(getTargets(element)).toEqual([]);
        expect(getItemPeers(element)).toEqual([]);
    });

    test('programmatic actions are no-ops without a document', () => {
        const element = {
            hasAttribute: () => false,
            style: {},
        } as unknown as HTMLElement;

        expect(() => moveBy(element, { x: 10 })).not.toThrow();
        expect(() => moveTo(element, { x: 10 })).not.toThrow();
        expect(() => reset(element)).not.toThrow();
    });

    test('the manager is never created without a document', () => {
        expect(() => sleep()).not.toThrow();
        expect(() => wakeup()).not.toThrow();
        expect(isSleeping()).toBe(true);
    });
});
