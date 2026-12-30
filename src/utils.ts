/**
 * EffDnD v5 helpers
 */

import type {
    DragDetail,
    DragEndDetail,
    DragEnterDetail,
    DragLeaveDetail,
    DragStartDetail,
    DropDetail,
    EventDetail,
    EventListener,
    ItemParams,
    ScopeParams,
    TargetAction,
    TargetParams,
    TriggerParams,
} from './types';
import {
    ACTIONS,
    ATTRS,
    DIVIDERS,
    EVENT,
    PHASES,
    SELECTORS,
    STATES,
} from './constants';
import {
    formatAttrParams,
    formatTranslate,
    parseAttrParams,
    parseTranslate,
} from './internal';

/* ── Local types ── */

type Subscribe<T extends EventDetail> =
    (listener: EventListener<T>, ref?: HTMLElement) => () => void;

/* ── Public types ── */

/**
 * Attribute helper result
 */
export type AttrObject = Record<string, string> & {
    [Symbol.toPrimitive]: () => string;
};

/* ── Local utils ── */

/** Every known action, used to reject a typo instead of casting it. */
const ACTIONS_LIST = Object.values(ACTIONS) as string[];

const isAction = (value: unknown): value is TargetAction =>
    typeof value === 'string' && ACTIONS_LIST.includes(value);

const formAttrObj = (name: string, value: string): AttrObject =>
    Object.defineProperties({}, {
        [name]: {
            value,
            enumerable: true,
        },
        [Symbol.toPrimitive]: {
            value: () => value,
        },
    }) as AttrObject;

/**
 * Resolve the targets of a scope, filtered by `target`
 */
const resolveTargets = (
    scope: HTMLElement,
    item: HTMLElement | null,
    filter: string | string[] | true | undefined,
): HTMLElement[] => {
    if (typeof scope?.querySelectorAll !== 'function') return [];

    const names = Array.isArray(filter)
        ? filter.map(name => name.trim()).filter(Boolean)
        : typeof filter === 'string' && filter
            ? filter.split(DIVIDERS.LIST).map(name => name.trim()).filter(Boolean)
            : [];
    const candidates: HTMLElement[] = [];
    if (scope.matches(SELECTORS.TARGET)) candidates.push(scope);
    scope.querySelectorAll<HTMLElement>(SELECTORS.TARGET).forEach(element => candidates.push(element));

    return candidates.filter(element => {
        if (isDisabled(element)) return false;
        const { action, name } = targetParams(element);
        // `remove` inserts nothing;
        // the other actions move the item into the target,
        // so the target must not be the item or its descendant
        const inserts =
            action === ACTIONS.APPEND ||
            action === ACTIONS.PREPEND ||
            action === ACTIONS.REORDER;
        if (inserts && item && item.contains(element)) return false;
        if (names.length && (!name || !names.includes(name))) return false;
        return true;
    });
};

/**
 * Subscribe to a concrete `effdnd` PHASES
 */
const subscribe = <T extends EventDetail>(type: T['type']): Subscribe<T> => (listener, ref) => {
    const doc = ref?.ownerDocument ?? globalThis.document;
    if (!doc) return () => {};
    const element = ref ?? doc.body ?? doc.documentElement;
    if (!element) return () => {};
    const handler = (event: Event): void => {
        const detail = (event as CustomEvent<EventDetail>).detail;
        if (!detail || detail.type !== type) return;
        listener(event as CustomEvent<T>);
    };
    element.addEventListener(EVENT, handler);
    return () => element.removeEventListener(EVENT, handler);
};

/* ── Public utils ── */

/**
 * `data-dnd-trigger="item:card-1;axis:y"`
 */
export const triggerAttrs = (params: TriggerParams): AttrObject =>
    formAttrObj(ATTRS.TRIGGER, formatAttrParams(params));

/**
 * `data-dnd-target="action:append;name:trash"`
 */
export const targetAttrs = (params: TargetParams): AttrObject =>
    formAttrObj(ATTRS.TARGET, formatAttrParams(params));

/**
 * `data-dnd-item="name:card-1"`
 */
export const itemAttrs = ({ name = '' }: ItemParams = {}): AttrObject =>
    formAttrObj(ATTRS.ITEM, name ? formatAttrParams({ name }) : '');

/**
 * `data-dnd-scope="name:board"`
 */
export const scopeAttrs = ({ name = '' }: ScopeParams = {}): AttrObject =>
    formAttrObj(ATTRS.SCOPE, name ? formatAttrParams({ name }) : '');

/**
 * `data-dnd-disabled`
 * @description
 * A bare marker that disables the element and its whole subtree
 * for every role — trigger, item, target and scope
 */
export const disabledAttrs = (): AttrObject => formAttrObj(ATTRS.DISABLED, '');

/**
 * Whether an actor is disabled
 * @description
 * The marker is inherited through `closest`,
 * so a disabled container switches off everything inside it
 */
export const isDisabled = (element: Element): boolean => {
    if (typeof element?.closest !== 'function') return false;
    return element.closest(SELECTORS.DISABLED) !== null;
};

/**
 * Read item params
 */
export const itemParams = (element: Element): ItemParams => {
    const parsed = parseAttrParams(element.getAttribute?.(ATTRS.ITEM));
    return { name: typeof parsed.name === 'string' && parsed.name ? parsed.name : undefined };
};

/**
 * Read scope params
 */
export const scopeParams = (element: Element): ScopeParams => {
    const parsed = parseAttrParams(element.getAttribute?.(ATTRS.SCOPE));
    return { name: typeof parsed.name === 'string' && parsed.name ? parsed.name : undefined };
};

/**
 * Read trigger params
 * @description
 * `target` is always a list on read: an empty list means no filter
 */
export const triggerParams = (element: Element): TriggerParams => {
    const parsed = parseAttrParams(element.getAttribute?.(ATTRS.TRIGGER));
    const list = typeof parsed.target === 'string'
        ? parsed.target.split(DIVIDERS.LIST).map(part => part.trim()).filter(Boolean)
        : [];
    return {
        item: typeof parsed.item === 'string' && parsed.item ? parsed.item : undefined,
        scope: typeof parsed.scope === 'string' && parsed.scope ? parsed.scope : undefined,
        target: list.length ? list : undefined,
        axis: parsed.axis === 'x' || parsed.axis === 'y' ? parsed.axis : undefined,
    };
};

/**
 * Read target params
 */
export const targetParams = (element: Element): TargetParams => {
    const parsed = parseAttrParams(element.getAttribute?.(ATTRS.TARGET));
    const action = isAction(parsed.action) ? parsed.action : undefined;
    const name = typeof parsed.name === 'string' && parsed.name ? parsed.name : undefined;
    if (action === ACTIONS.REORDER) {
        const axis = parsed.axis === 'x' || parsed.axis === 'y' ? parsed.axis : undefined;
        return { action, name, axis };
    }
    return { action, name };
};

/**
 * Resolve the item of a trigger from already parsed params
 */
const itemOf = (trigger: HTMLElement, params: TriggerParams): HTMLElement | null => {
    if (typeof trigger?.closest !== 'function' || isDisabled(trigger)) return null;
    const { item: name } = params;
    let node: Element | null = trigger;
    while (node) {
        const found: HTMLElement | null = node.closest<HTMLElement>(SELECTORS.ITEM);
        if (!found) return null;
        if (!name || itemParams(found).name === name) return found;
        node = found.parentElement;
    }
    return null;
};

/**
 * Resolve the scope of a trigger from already parsed params
 * @description
 * A named scope that is not found yields `null`:
 * falling back to the document root would silently widen the drag
 * to every target on the page. An unnamed trigger keeps the root fallback
 */
const scopeOf = (trigger: HTMLElement, params: TriggerParams): HTMLElement | null => {
    if (isDisabled(trigger)) return null;
    const doc = trigger.ownerDocument;
    const root = (doc?.body ?? doc?.documentElement ?? trigger) as HTMLElement;
    if (typeof trigger.closest !== 'function') return root;

    const { scope: name } = params;
    if (name === '*') return root;
    if (name) {
        let node: Element | null = trigger;
        while (node) {
            const found: HTMLElement | null = node.closest<HTMLElement>(SELECTORS.SCOPE);
            if (!found) break;
            if (scopeParams(found).name === name) return found;
            node = found.parentElement;
        }
        return null;
    }
    return trigger.closest<HTMLElement>(SELECTORS.SCOPE) ?? root;
};

/**
 * Resolve the item of a trigger
 * @description
 * A disabled trigger yields `null`
 */
export const getItem = (trigger: HTMLElement | null): HTMLElement | null =>
    trigger ? itemOf(trigger, triggerParams(trigger)) : null;

/**
 * Resolve the scope of a trigger
 * @description
 * `null` when there is no trigger, no document to fall back to,
 * the trigger sits inside a disabled subtree,
 * or a named scope is not found
 */
export const getScope = (trigger: HTMLElement | null): HTMLElement | null =>
    trigger ? scopeOf(trigger, triggerParams(trigger)) : null;

/**
 * Resolve the targets of a trigger
 * @description
 * The trigger attribute is parsed once for the whole resolution
 */
export const getTargets = (trigger: HTMLElement): HTMLElement[] => {
    if (typeof trigger?.closest !== 'function') return [];
    const params = triggerParams(trigger);
    const scope = scopeOf(trigger, params);
    if (!scope) return [];
    return resolveTargets(scope, itemOf(trigger, params), params.target);
};

/**
 * The item and its siblings, excluding the clone
 * @description
 * A disabled neighbour is kept:
 * it still occupies a slot in the list,
 * so it must count when the position is computed
 */
export const getItemPeers = (item: HTMLElement | null): HTMLElement[] => {
    if (!item || typeof item.matches !== 'function') return [];
    if (!item.matches(SELECTORS.ITEM)) return [];
    const parent = item.parentElement;
    if (!parent) return [item];
    return Array.from(parent.children).filter(
        child => child.matches(SELECTORS.ITEM) && child.getAttribute(ATTRS.STATE) !== STATES.ACTIVE,
    ) as HTMLElement[];
};

/**
 * Shift an item by a delta
 */
export const moveBy = (element: HTMLElement, delta: { x?: number; y?: number }): void => {
    if (!element?.hasAttribute?.(ATTRS.ITEM)) return;
    const current = parseTranslate(element.style.translate);
    element.style.translate = formatTranslate({
        x: current.x + (delta.x || 0),
        y: current.y + (delta.y || 0),
    });
};

/**
 * Set an absolute `translate` on an item
 */
export const moveTo = (element: HTMLElement, translate: { x?: number; y?: number }): void => {
    if (!element?.hasAttribute?.(ATTRS.ITEM)) return;
    element.style.translate = formatTranslate(translate);
};

/**
 * Clear the `translate` of an item
 */
export const reset = (element: HTMLElement): void => {
    if (!element?.hasAttribute?.(ATTRS.ITEM)) return;
    element.style.translate = '';
};

/**
 * `dragstart` subscription
 */
export const onDragStart = subscribe<DragStartDetail>(PHASES.DRAG_START);

/**
 * `drag` subscription
 */
export const onDrag = subscribe<DragDetail>(PHASES.DRAG);

/**
 * `dragenter` subscription
 */
export const onDragEnter = subscribe<DragEnterDetail>(PHASES.DRAG_ENTER);

/**
 * `dragleave` subscription
 */
export const onDragLeave = subscribe<DragLeaveDetail>(PHASES.DRAG_LEAVE);

/**
 * `drop` subscription
 */
export const onDrop = subscribe<DropDetail>(PHASES.DROP);

/**
 * `dragend` subscription
 */
export const onDragEnd = subscribe<DragEndDetail>(PHASES.DRAG_END);
