/**
 * Internal helpers tests — run in the browser project
 */
import { describe, expect, test } from 'vitest';
import {
    formatAttrParams,
    formatTranslate,
    parseAttrParams,
    parsePx,
    parseTranslate,
} from '../src/internal';

describe('Internal utils', () => {
    describe('formatAttrParams():', () => {
        test('a true value is written as a bare marker', () => {
            expect(formatAttrParams({ disabled: true })).toBe('disabled');
        });

        test('a non-empty list is joined with a comma', () => {
            expect(formatAttrParams({ target: ['alpha', 'beta'] })).toBe('target:alpha,beta');
        });

        test('an empty list is skipped', () => {
            expect(formatAttrParams({ target: [] })).toBe('');
        });

        test('undefined, null and false are skipped', () => {
            expect(formatAttrParams({ item: undefined, scope: null, axis: false })).toBe('');
        });

        test('a string and a number are written as key:value', () => {
            expect(formatAttrParams({ name: 'card', count: 0 })).toBe('name:card;count:0');
        });
    });

    describe('parseAttrParams():', () => {
        test('a missing value yields no params', () => {
            expect(parseAttrParams(null)).toEqual({});
            expect(parseAttrParams(undefined)).toEqual({});
            expect(parseAttrParams('')).toEqual({});
        });

        test('an empty entry is skipped', () => {
            expect(parseAttrParams('item:card-1;;axis:y')).toEqual({ item: 'card-1', axis: 'y' });
        });

        test('an entry without a pair is a bare marker', () => {
            expect(parseAttrParams('disabled')).toEqual({ disabled: true });
        });

        test('an entry with an empty key is skipped', () => {
            expect(parseAttrParams(':value')).toEqual({});
        });

        test('a pair is split on the first divider', () => {
            expect(parseAttrParams('name:card:1')).toEqual({ name: 'card:1' });
        });
    });

    describe('parsePx():', () => {
        test('a missing value yields null', () => {
            expect(parsePx(null)).toBeNull();
            expect(parsePx(undefined)).toBeNull();
            expect(parsePx('')).toBeNull();
        });

        test('px and unitless numbers are parsed', () => {
            expect(parsePx('10px')).toBe(10);
            expect(parsePx('-1.5')).toBe(-1.5);
            expect(parsePx(' 4px ')).toBe(4);
        });

        test('any other unit yields null', () => {
            expect(parsePx('1rem')).toBeNull();
            expect(parsePx('50%')).toBeNull();
        });
    });

    describe('parseTranslate():', () => {
        test('a missing value yields zero offsets', () => {
            expect(parseTranslate(null as unknown as string)).toEqual({ x: 0, y: 0 });
            expect(parseTranslate(undefined as unknown as string)).toEqual({ x: 0, y: 0 });
        });

        test('both offsets are parsed', () => {
            expect(parseTranslate('10px 20px')).toEqual({ x: 10, y: 20 });
        });

        test('a single offset leaves y at zero', () => {
            expect(parseTranslate('10px')).toEqual({ x: 10, y: 0 });
        });

        test('a non-px unit falls back to zero', () => {
            expect(parseTranslate('1rem 2rem')).toEqual({ x: 0, y: 0 });
        });
    });

    describe('formatTranslate():', () => {
        test('a non-finite offset becomes zero', () => {
            expect(formatTranslate({ x: Number.NaN, y: Number.POSITIVE_INFINITY })).toBe('0px 0px');
        });

        test('a finite offset is written as px', () => {
            expect(formatTranslate({ x: -1.5, y: 20 })).toBe('-1.5px 20px');
        });

        test('a missing offset defaults to zero', () => {
            expect(formatTranslate({})).toBe('0px 0px');
        });
    });
});
