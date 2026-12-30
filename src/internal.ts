/**
 * EffDnD v5 internal helpers
 */

import { DIVIDERS } from './constants';

/**
 * Attribute value
 */
export type AttrValue = string | number | boolean | undefined | null | string[];

/**
 * Parsed attribute params
 */
export type ParsedParams = Record<string, string | true>;

/**
 * Serialize params into `key:value;key:value`
 * @description
 * Adds no trailing divider: `data-dnd-item="name:card-1"`
 */
export const formatAttrParams = (params: Record<string, AttrValue>): string =>
    Object.entries(params)
        .reduce<string[]>((acc, [key, value]) => {
            if (value === true) acc.push(key);
            else if (Array.isArray(value)) {
                if (value.length) acc.push(`${key}${DIVIDERS.PAIR}${value.join(DIVIDERS.LIST)}`);
            } else if (value !== undefined && value !== null && value !== false) {
                acc.push(`${key}${DIVIDERS.PAIR}${value}`);
            }
            return acc;
        }, [])
        .join(DIVIDERS.ENTRY);

/**
 * Parse `key:value;key:value` into params
 */
export const parseAttrParams = (value: string | null | undefined): ParsedParams => {
    if (!value) return {};
    return value.split(DIVIDERS.ENTRY).reduce<ParsedParams>((acc, entry) => {
        if (!entry) return acc;
        const index = entry.indexOf(DIVIDERS.PAIR);
        if (index === -1) {
            acc[entry] = true;
            return acc;
        }
        const key = entry.slice(0, index);
        if (!key) return acc;
        acc[key] = entry.slice(index + 1);
        return acc;
    }, {});
};

/**
 * A number with an optional `px` unit
 */
const PX_VALUE = /^(-?\d*\.?\d+)(?:px)?$/;

/**
 * Parse a `px` or unitless number, `null` for any other unit
 */
export const parsePx = (value: string | null | undefined): number | null => {
    const match = value ? PX_VALUE.exec(value.trim()) : null;
    return match ? Number.parseFloat(match[1]) : null;
};

/**
 * Parse a `translate` value into offsets
 * @description
 * Only `px` and unitless numbers are accepted
 */
export const parseTranslate = (translate: string): { x: number; y: number } => {
    const parts = (translate ?? '').trim().split(/\s+/).filter(Boolean);
    return { x: parsePx(parts[0]) ?? 0, y: parsePx(parts[1]) ?? 0 };
};

/**
 * Format offsets into a `translate` value
 * @description
 * A non-finite offset becomes `0`
 */
export const formatTranslate = ({ x = 0, y = 0 }: { x?: number; y?: number }): string =>
    `${Number.isFinite(x) ? x : 0}px ${Number.isFinite(y) ? y : 0}px`;
