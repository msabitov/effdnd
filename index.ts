/**
 * EffDnD — Self-confident Drag and Drop
 *
 * Data-attribute based library
 *
 * Usage:
 *   import { onDrag, onDrop } from 'effdnd';
 *
 *   onDrag((e) => console.log(e));
 *   onDrop((e) => console.log(e));
 *
 * HTML:
 *   <div data-dnd-scope="list" data-dnd-reorder="y">
 *     <div data-dnd-item="1">
 *        <span data-dnd-trigger>⠿</span> Item 1
 *     </div>
 *     <div data-dnd-item="2">
 *        <span data-dnd-trigger>⠿</span> Item 2
 *     </div>
 *     <div data-dnd-target="trash" data-dnd-transfer="remove">🗑️</div>
 *   </div>
 */

/* ───────────────────────────── Types ───────────────────────────── */

/**
 * Trigger params
 */
export type TriggerParams = {
    /**
     * Item key
     */
    item?: string;
    /**
     * Scope key
     */
    scope?: string;
    /**
     * Targets key prefix
     */
    target?: string;
    /**
     * Triggering distance
     */
    dist?: string;
    /**
     * DnD axis
     */
    axis?: string;
};

/**
 * EffDND event type
 */
export type EventType =
    | 'dragstart'
    | 'drag'
    | 'dragend'
    | 'dragenter'
    | 'dragleave'
    | 'drop'
    | 'transfer'
    | 'reorder';

export type ReorderAxis = 'x' | 'y';
export type TransferAction = 'append' | 'prepend' | 'remove';

export interface Keys {
    item: string;
    scope: string;
    target: string;
}
export interface DnDDetail {
    type: EventType;
    trigger: HTMLElement;
    activeItem: HTMLElement;
    passiveItem: HTMLElement | null;
    scope: HTMLElement;
    activeTarget: HTMLElement | null;
    passiveTargets: HTMLElement[];
    keys: Keys;
    originalEvent: PointerEvent;
}

export interface DnDEvent extends CustomEvent<DnDDetail> {}
export type DnDEventListener = (event: DnDEvent) => void;

interface DragSession {
    // elements
    trigger: HTMLElement;
    scope: HTMLElement;
    activeItem: HTMLElement;
    passiveItem: HTMLElement | null;
    activeTarget: HTMLElement | null;
    passiveTargets: HTMLElement[];

    // params
    transition: string;
    dist?: number;
    /** Combined/effective axis inside the reorder zone (triggerAxis ?? reorderAxis) */
    axis?: 'x' | 'y';
    /** Hard axis constraint from `data-dnd-trigger="axis:x|y"` — always applies */
    triggerAxis?: 'x' | 'y';
    /** Contextual axis from the reorder zone — only constrains while in-zone */
    reorderAxis?: 'x' | 'y';
    transferAction?: string;

    // reorder params
    /** The [data-dnd-reorder] zone whose direct item children get permuted */
    reorderContainer?: HTMLElement | null;
    order?: {
        prev: { elem: HTMLElement; rect: DOMRect }[];
        next: { elem: HTMLElement; rect: DOMRect }[];
        currentIndex: number;
        nextIndex: number;
    };
    
    keys: Required<Keys>;
    position: {
        startX: number;
        startY: number;
        offsetX: number;
        offsetY: number;
        minX: number;
        maxX: number;
        minY: number;
        maxY: number;
        scopeRect: DOMRect;
        itemRect: DOMRect;
        /** Full outer width including margin and parent gap (for reorder offset) */
        itemOuterWidth?: number;
        /** Full outer height including margin and parent gap (for reorder offset) */
        itemOuterHeight?: number;
    };
    initCursor: string;
    captured?: boolean;

    // auto-scroll
    scrollContainer?: HTMLElement | null;
    scrollThreshold?: number;
    scrollSpeed?: number;
    lastScrollTop?: number;
    lastScrollLeft?: number;

    /** Cached scrollHeight at drag start (avoids live growth during drag) */
    initialScrollHeight?: number;
    /** Cached scrollWidth at drag start (avoids live growth during drag) */
    initialScrollWidth?: number;

    // continuous scroll loop (rAF-based)
    scrollLoopId?: number;
    /** Last known pointer X for the rAF scroll loop */
    lastPointerX?: number;
    /** Last known pointer Y for the rAF scroll loop */
    lastPointerY?: number;
    /** Calculated scroll delta X (set by checkScrollZone, consumed by scrollLoop) */
    scrollDx?: number;
    /** Calculated scroll delta Y (set by checkScrollZone, consumed by scrollLoop) */
    scrollDy?: number;

    originalEvent: PointerEvent;
}

/* ─────────────────────── Constants and utils ─────────────────────── */

const UNSUBSCRIBE_SYMBOL = Symbol('effdnd-unsubscribe');
const ATTR_LIST = [
    'trigger', 'item', 'scope', 'target',
    'state', 'transition', 'reorder', 'transfer',
    'scroll', 'disabled'
] as const;
const EVENT_MAP: Record<EventType, string> = {
    dragstart: 'effdragstart',
    drag: 'effdrag',
    dragend: 'effdragend',
    dragenter: 'effdragenter',
    drop: 'effdrop',
    dragleave: 'effdragleave',
    reorder: 'effreorder',
    transfer: 'efftransfer',
};

const { ATTR, SELECTOR } = ATTR_LIST.reduce((acc, key) => {
    const attr = `data-dnd-${key}`;
    const ukey = key.toUpperCase() as Uppercase<typeof key>;
    acc.ATTR[ukey] = attr;
    acc.SELECTOR[ukey] = `[${attr}]`;
    return acc;
}, {ATTR: {}, SELECTOR: {}} as {
    ATTR: Record<Uppercase<typeof ATTR_LIST[number]>, string>;
    SELECTOR: Record<Uppercase<typeof ATTR_LIST[number]>, string>;
});
const DEF_TRANSITION = '100ms linear 0ms';
const DIVIDER = ':';
const stringify = (obj: object) => Object.entries(obj).map(([k, v]) => k + DIVIDER + v + ';').join('');
const parse = (attr: string) => attr ? attr.split(';').reduce((acc, entry) => {
    const [key, val] = entry.split(DIVIDER);
    if (key && val) acc[key] = val;
    return acc;
}, {} as Record<string, string>) : {};
const formAttrObj = (attr: string, value: string | number) => {
    return Object.defineProperties({}, {
        [attr]: {
            value,
            enumerable: true
        },
        [Symbol.toPrimitive]: {
            value: () => value,
        }
    });
}
const parseTranslate = (translate: string): { x: number; y: number } => {
    const parts = translate.split(' ').map(s => Number.parseInt(s) || 0);
    return { x: parts[0] || 0, y: parts[1] || 0 };
}

/* ─────────────────────── DnDManager class ─────────────────────── */

/**
 * Main DnD class. Manages MutationObserver, trigger listeners, and drag sessions.
 */
class DnDManager {
    static root: Element | undefined;
    static observer: MutationObserver | undefined;
    static events = EVENT_MAP;

    /* ── Actors helpers ── */

    /**
     * Get the item element for a given trigger.
     *
     * - If trigger has `data-dnd-trigger="item:name"` → finds closest `[data-dnd-item~="name"]`
     * - Else finds closest `[data-dnd-item]`
     */
    static getItem(trigger: HTMLElement): HTMLElement | null {
        const triggerAttr = trigger.getAttribute(ATTR.TRIGGER);
        const {item} = parse(triggerAttr || '') as TriggerParams;
        if (item) return trigger.closest(`[${ATTR.ITEM}="${item}"]`) as HTMLElement;
        return trigger.closest(SELECTOR.ITEM) as HTMLElement;
    }

    /**
     * Get item siblings within the same parent container.
     * Only elements with `data-dnd-item` attribute are counted.
     */
    static getItemSiblings(item: HTMLElement): HTMLElement[] {
        const parent = item.parentElement;
        if (!parent) return [item];
        // Exclude the visually dragged clone: since the clone lives inside the
        // item's parent too (to keep cascaded styles), it would otherwise count
        // as a sibling and corrupt reorder math. The clone is the element with
        // data-dnd-state="active".
        return Array.from(parent.children).filter(
            child => child.matches(SELECTOR.ITEM) && child.getAttribute(ATTR.STATE) !== 'active'
        ) as HTMLElement[];
    }

    /**
     * Get the closest reorder-zone container for an item (independent of scope).
     * Returns `null` if the item is not inside any reorder zone.
     */
    static getReorderContainer(item: HTMLElement): HTMLElement | null {
        return item.closest(SELECTOR.REORDER) as HTMLElement | null;
    }

    /**
     * Get the scope element for a given trigger.
     *
     * - If trigger has `data-dnd-trigger="scope:name"` → finds closest `[data-dnd-scope~="name"]`
     * - If trigger has no `scope:name` → finds closest `[data-dnd-scope]`
     * - Falls back to DnD.root
     */
    static getScope(trigger: HTMLElement): HTMLElement {
        const triggerAttr = trigger.getAttribute(ATTR.TRIGGER);
        const { scope } = parse(triggerAttr || '') as TriggerParams;
        // scope:* — wildcard, отключает scope-ограничение, возвращает root
        if (scope === '*') {
            return DnDManager.root ? DnDManager.root as HTMLElement : trigger;
        }
        return trigger.closest(
            scope
                ? `[${ATTR.SCOPE}="${scope}"]`
                : SELECTOR.SCOPE
        ) as HTMLElement || (DnDManager.root ? DnDManager.root as HTMLElement : trigger);
    }

    /**
     * Get target elements for a given trigger within its scope.
     * 
     *  - If trigger has `data-dnd-target="target:name"` → finds closest `[data-dnd-target^="name"]`
     *  - Else finds all `[data-dnd-target]` inside the scope
     */
    static getTargets(trigger: HTMLElement): HTMLElement[] {
        const scope = DnDManager.getScope(trigger) as HTMLElement;
        // Таргеты ищутся всегда, независимо от reorder-зон
        const triggerAttr = trigger.getAttribute(ATTR.TRIGGER);
        const { target } = parse(triggerAttr || '') as TriggerParams;
        const selector = target
            ? `[${ATTR.TARGET}^="${target}"]`
            : SELECTOR.TARGET;
        const targetElements = scope.querySelectorAll<HTMLElement>(selector);
        const filtered = Array.from(targetElements).filter(el => !el.contains(trigger));
        return filtered;
    }

    // actions

    /**
     * Reset translate effects on an `data-dnd-item`
     */
    static reset(element: HTMLElement): void {
        const itemAttr = element.getAttribute(ATTR.ITEM);
        if (!itemAttr) return;
        element.style.translate = '';
    }

    /**
     * Move a `data-dnd-item` element by position delta
     */
    static moveBy(element: HTMLElement, delta: {
        x?: number;
        y?: number;
    }): void {
        const itemAttr = element.getAttribute(ATTR.ITEM);
        if (!itemAttr) return;
        const current = parseTranslate(element.style.translate);
        const next = {
            x: current.x + (delta.x || 0),
            y: current.y + (delta.y || 0)
        };
        element.style.translate = `${next.x}px ${next.y}px`;
    }

    /**
     * Move a `data-dnd-item` element to position
     */
    static moveTo(element: HTMLElement, translate: {
        x?: number;
        y?: number;
    }): void {
        const itemAttr = element.getAttribute(ATTR.ITEM);
        if (!itemAttr) return;
        element.style.translate = `${translate.x || 0}px ${translate.y || 0}px`;
    }

    // init

    static init(): void {
        if (DnDManager.observer) return;
        DnDManager.root = globalThis.document?.body;
        if (!DnDManager.root) return;

        // Triggers are typed as `any` because the UNSUBSCRIBE_SYMBOL index
        // signature lives only on the trigger elements, not on HTMLElement.
        const handleTrigger = (trigger: any) => {
            trigger.addEventListener('pointerdown', DnDManager.handlePointerDown)
            trigger[UNSUBSCRIBE_SYMBOL] = () => trigger.removeEventListener('pointerdown', DnDManager.handlePointerDown)
        };
        const cleanupTrigger = (trigger: any) => {
            trigger[UNSUBSCRIBE_SYMBOL]?.();
        };
        const processNodes = (nodes: NodeList, fn: (el: any) => void) => {
            for (const node of nodes) {
                if (node.nodeType !== Node.ELEMENT_NODE) continue;
                const el = node as Element;
                if (el.matches(SELECTOR.TRIGGER)) fn(el);
                el.querySelectorAll(SELECTOR.TRIGGER).forEach(fn);
            }
        };

        DnDManager.root.querySelectorAll(SELECTOR.TRIGGER).forEach(handleTrigger);
        const observerCallback: MutationCallback = (mutationList) => {
            for (const mutation of mutationList) {
                processNodes(mutation.addedNodes, handleTrigger);
                processNodes(mutation.removedNodes, cleanupTrigger);
            }
        };
        DnDManager.observer = new MutationObserver(observerCallback);
        if (document.readyState !== 'loading') DnDManager.observe();
        else document.addEventListener('DOMContentLoaded', DnDManager.observe);
    }

    /**
     * Start observing
     */
    static observe(): void {
        if (!DnDManager.observer || !DnDManager.root) return;
        DnDManager.observer.observe(DnDManager.root, {
            childList: true,
            subtree: true
        });
    }

    /**
     * Stop observing
     */
    static unobserve(): void {
        if (DnDManager.observer) DnDManager.observer.disconnect();
    }

    /**
     * Attach global pointer listeners to the root (capture phase).
     * These cover move/up/cancel for the whole drag session.
     */
    static addGlobalListeners(root: Element): void {
        root.addEventListener('pointermove', DnDManager.handlePointerMove as EventListener, { capture: true });
        root.addEventListener('pointerup', DnDManager.handlePointerUp as EventListener, { capture: true });
        root.addEventListener('pointercancel', DnDManager.handlePointerUp as EventListener, { capture: true });
    }

    /**
     * Detach the global pointer listeners from the root (capture phase).
     */
    static removeGlobalListeners(root: Element): void {
        root.removeEventListener('pointermove', DnDManager.handlePointerMove as EventListener, { capture: true });
        root.removeEventListener('pointerup', DnDManager.handlePointerUp as EventListener, { capture: true });
        root.removeEventListener('pointercancel', DnDManager.handlePointerUp as EventListener, { capture: true });
    }

    /**
     * Full teardown: disconnects observer, removes all trigger listeners,
     * clears global pointer listeners, and resets the manager so init()
     * can be called again (e.g., SPA mount/unmount cycle).
     */
    static destroy(): void {
        DnDManager.unobserve();
        if (DnDManager.root) {
            DnDManager.root.querySelectorAll(SELECTOR.TRIGGER).forEach((el: any) => {
                el[UNSUBSCRIBE_SYMBOL]?.();
            });
            DnDManager.removeGlobalListeners(DnDManager.root);
        }
        DnDManager.root = undefined;
        DnDManager.observer = undefined;
        DnDManager.session = null;
    }

    // drag and drop session

    /** Current active drag session (only one at a time) */
    static session: DragSession | null = null;

    // pointer events handlers

    /**
     * `pointerdown` handler. Creates a DragSession and sets up global
     * `pointermove` / `pointerup` listeners on `DnD.root`
     */
    static handlePointerDown(event: PointerEvent): void {
        // Prevent re-entry while another drag is active
        if (DnDManager.session) return;
        const trigger: HTMLElement = event.currentTarget as HTMLElement;

        // Mouse button filter
        if (event.button !== 0) return;

        // Disabled check
        if (trigger.hasAttribute(ATTR.DISABLED)) return;

        // Ensure the event originated from within the trigger element
        if (!event.target || !trigger.contains(event.target as Node)) return;

        event.preventDefault();

        // Resolve roles
        const scope = DnDManager.getScope(trigger) as HTMLElement;
        let item = DnDManager.getItem(trigger) as HTMLElement | null;
        if (!item) return;
        const passiveTargets = DnDManager.getTargets(trigger);

        const triggerParams = parse(trigger.getAttribute(ATTR.TRIGGER) as string) as TriggerParams;

        // reorder zone — find closest [data-dnd-reorder] from the item (independent of scope)
        const reorderContainer = DnDManager.getReorderContainer(item);
        const reorderAxis = reorderContainer?.getAttribute(ATTR.REORDER) as ReorderAxis | null;

        // triggering params
        const dist = triggerParams.dist ? Number(triggerParams.dist) : 0;
        // Axis priority: an explicit `axis:x|axis:y` on the trigger wins over
        // the reorder container's own axis. Falling back to the reorder zone
        // keeps list sorting working when the trigger carries no axis param.
        const triggerAxis = (triggerParams.axis === 'x' || triggerParams.axis === 'y')
            ? triggerParams.axis
            : undefined;
        const axis = (triggerAxis || reorderAxis) as DragSession['axis'];

        const itemRect = item.getBoundingClientRect();
        const scopeRect = scope.getBoundingClientRect();

        // Compute margin-aware outer dimensions for reorder offset
        const itemStyle = getComputedStyle(item);
        const parentEl = item.parentElement;
        const parentStyle = parentEl ? getComputedStyle(parentEl) : null;
        const marginTop = parseFloat(itemStyle.marginTop) || 0;
        const marginBottom = parseFloat(itemStyle.marginBottom) || 0;
        const marginLeft = parseFloat(itemStyle.marginLeft) || 0;
        const marginRight = parseFloat(itemStyle.marginRight) || 0;
        const rowGap = parentStyle ? (parseFloat(parentStyle.rowGap) || parseFloat(parentStyle.gap) || 0) : 0;
        const columnGap = parentStyle ? (parseFloat(parentStyle.columnGap) || parseFloat(parentStyle.gap) || 0) : 0;
        const itemOuterWidth = itemRect.width + marginLeft + marginRight + columnGap;
        const itemOuterHeight = itemRect.height + marginTop + marginBottom + rowGap;
        // transition params
        const transition = trigger.getAttribute(ATTR.TRANSITION) || scope.getAttribute(ATTR.TRANSITION) || DEF_TRANSITION;

        // Key descriptors
        const keys: Required<Keys> = {
            item: item.getAttribute(ATTR.ITEM) || '',
            scope: scope.getAttribute(ATTR.SCOPE) || '',
            target: ''
        };

        // Offset computation (respects existing translate)
        const existingTranslate = parseTranslate(item.style.translate);
        const currentOffsetX = existingTranslate.x;
        const currentOffsetY = existingTranslate.y;

        const minX = scopeRect.left - (itemRect.left - currentOffsetX);
        const maxX = scopeRect.right - (itemRect.right - currentOffsetX);
        const minY = scopeRect.top - (itemRect.top - currentOffsetY);
        const maxY = scopeRect.bottom - (itemRect.bottom - currentOffsetY);

        const initCursor = getComputedStyle(scope).cursor;

        let passiveItem: HTMLElement | null = null;
        // reorder preparation
        let order: {
            prev: { elem: HTMLElement; rect: DOMRect }[];
            next: { elem: HTMLElement; rect: DOMRect }[];
            currentIndex: number;
            nextIndex: number;
        } | undefined = undefined;
        if (reorderContainer) {
            const children = DnDManager.getItemSiblings(item);
            const currentIndex = children.indexOf(item);
            order = {
                currentIndex,
                nextIndex: currentIndex,
                prev: children.slice(0, currentIndex).toReversed().map(elem => {
                    elem.style.transition = transition;
                    return { elem, rect: elem.getBoundingClientRect() };
                }),
                next: children.slice(currentIndex + 1).map(elem => {
                    elem.style.transition = transition;
                    return { elem, rect: elem.getBoundingClientRect() };
                })
            };
        }
        
        // Always create a clone of the item for the drag visual.
        // It is inserted into the item's own parent (not document.body) so that
        // cascaded / inherited styles (selectors like `ul > li`, `.zone .card`,
        // inherited properties) still apply to the clone. `position:fixed`
        // keeps it visually detached from the flow, exactly like before, and
        // `top/left` (viewport px) anchor it to the item's original position.
        // NOTE: an ancestor with `transform`/`filter`/`perspective` turns
        // `fixed` into `absolute`, which would offset these coordinates — see
        // DOCS.md for the workaround (avoid transformed ancestors, or inline
        // the appearance styles).
        passiveItem = item;
        item = passiveItem.cloneNode(true) as HTMLElement;
        item.style.position = 'fixed';
        item.style.top = itemRect.top + 'px';
        item.style.left = itemRect.left + 'px';
        item.style.height = itemRect.height + 'px';
        item.style.width = itemRect.width + 'px';
        item.style.margin = '0px';
        item.style.pointerEvents = 'none';
        item.style.zIndex = '9999';
        item.style.transition = transition;
        (passiveItem.parentElement || document.body).appendChild(item);

        // Hide original from pointer-events so elementFromPoint works
        passiveItem.style.pointerEvents = 'none';
        passiveItem.style.touchAction = 'none';

        // Auto-scroll setup — find closest [data-dnd-scroll] ancestor
        let scrollContainer: HTMLElement | null | undefined;
        let scrollThreshold: number | undefined;
        let scrollSpeed: number | undefined;
        let initialScrollHeight: number | undefined;
        let initialScrollWidth: number | undefined;
        const scrollEl = trigger.closest<HTMLElement>(SELECTOR.SCROLL);
        if (scrollEl) {
            const val = scrollEl.getAttribute(ATTR.SCROLL);
            if (val) {
                const parsed = parse(val);
                scrollThreshold = parsed.threshold ? Number(parsed.threshold) || 30 : 30;
                scrollSpeed = parsed.speed ? Number(parsed.speed) || 10 : 10;
            } else {
                scrollThreshold = 30;
            }
            scrollContainer = scrollEl;
            initialScrollHeight = scrollEl.scrollHeight;
            initialScrollWidth = scrollEl.scrollWidth;
        }

        DnDManager.session = {
            trigger,
            activeItem: item,
            passiveItem,
            scope,
            activeTarget: null,
            passiveTargets,
            reorderContainer,
            
            keys,
            position: {
                // start
                startX: event.clientX, startY: event.clientY,
                // offset
                offsetX: currentOffsetX, offsetY: currentOffsetY,
                // limits
                minX, maxX, minY, maxY,
                // rect
                scopeRect, itemRect,
                // margin-aware outer dimensions (for reorder offset)
                itemOuterWidth,
                itemOuterHeight,
            },
            
            // params
            dist, axis, transition,
            triggerAxis,
            reorderAxis: reorderAxis as 'x' | 'y' | undefined,
            order, initCursor,
            // auto-scroll
            scrollContainer,
            scrollThreshold,
            scrollSpeed,
            initialScrollHeight,
            initialScrollWidth,
            // continuous scroll loop
            scrollLoopId: 0,
            lastPointerX: event.clientX,
            lastPointerY: event.clientY,
            originalEvent: event
        };

        // apply visual styles
        // - scope
        scope.style.cursor = 'grabbing';
        // - item
        item.style.pointerEvents = 'none';
        item.style.touchAction = 'none';
        item.style.transition = transition;
        // - original (passiveItem is always set — unconditional body clone)
        passiveItem.style.pointerEvents = 'none';

        // set state
        // - item (body clone)
        DnDManager.setElementState(item, 'active');
        // - scope
        DnDManager.setElementState(scope, 'passive');
        // - targets
        for (const target of passiveTargets) {
            DnDManager.setElementState(target, 'passive');
        }
        // - original
        DnDManager.setElementState(passiveItem, 'passive');

        // dispatch custom event on original element
        DnDManager.dispatch(passiveItem, 'dragstart', event);

        // Global move/up listeners
        DnDManager.addGlobalListeners(DnDManager.root!);

    }

    /**
     * `pointermove` handler. Updates item position, reorder offsets,
     * and target hover state.
     */
    static handlePointerMove = (event: PointerEvent): void => {
        const session = DnDManager.session;
        if (!session) return;

        event.preventDefault();

        const { position } = session;

        // Distance threshold
        if (session.dist) {
            const dx = Math.abs(position.startX - event.clientX);
            const dy = Math.abs(position.startY - event.clientY);
            if (dx < session.dist && dy < session.dist) return;
        }

        // Capture pointer after drag begins (prevents event loss when leaving window)
        // Protected by try-catch: synthetic test events lack an active pointer session
        if (!session.captured) {
            session.captured = true;
            try { session.trigger.setPointerCapture(event.pointerId); } catch { /* noop */ }
        }

        // Store pointer position for the continuous rAF scroll loop
        session.lastPointerX = event.clientX;
        session.lastPointerY = event.clientY;

        // ---- Move the item within scope bounds ----
        const item = session.activeItem;
        const { x: xval, y: yval } = DnDManager.computeTranslate(session, event.clientX, event.clientY);

        // ---- Reorder / Target detection (always, even during autoscroll) ----
        DnDManager.updatePointerState(event.clientX, event.clientY, event);

        if (!session.scrollLoopId) {
            // No scroll loop running → apply translate here. Wrapped in rAF to
            // batch with the next paint (avoids micro-frames from sync style
            // reads/writes). When scrollLoop IS active, it handles translate
            // every rAF frame — two competing writes would cause flicker.
            requestAnimationFrame(() => {
                item.style.translate = `${xval}px ${yval}px`;
            });
        }

        // Start scrollLoop on-demand when pointer enters scroll threshold zone
        DnDManager.checkScrollZone(event.clientX, event.clientY);

        // Scope boundary visual state
        const sr = position.scopeRect;
        const inside = sr.left <= event.clientX && sr.right >= event.clientX
            && sr.top <= event.clientY && sr.bottom >= event.clientY;
        DnDManager.setElementState(session.scope, inside ? 'passive' : 'active');
        DnDManager.dispatch(session.passiveItem, 'drag', event);
    }

    /**
     * `pointerup` / `pointercancel` handler. Finalises the drag:
     * executes reorder or transfer, dispatches final events, and
     * clears the session.
     */
    static handlePointerUp = (event: PointerEvent): void => {
        const session = DnDManager.session;
        if (!session) return;

        event.preventDefault();

        try {
            const { activeItem, passiveItem, scope, activeTarget, order } = session;
            // The original DOM element (body clone is the visual, original is the semantic)
            const domItem = passiveItem || activeItem;

            // Reset original element styles and reorder siblings upfront
            if (domItem) {
                domItem.style.transition = '';
                domItem.style.pointerEvents = '';
                domItem.style.touchAction = '';
                requestAnimationFrame(() => { domItem.style.translate = ''; });
            }
            if (order) {
                for (const { elem } of order.prev) { elem.style.translate = ''; elem.style.transition = ''; }
                for (const { elem } of order.next) { elem.style.translate = ''; elem.style.transition = ''; }
            }
            // Restore scope cursor
            scope.style.cursor = session.initCursor === 'auto' ? '' : session.initCursor;

            // Transfer resolves before reorder: a hovered transfer receiver
            // (e.g. delete/remove button inside a reorder zone) must win
            if (activeTarget && domItem) {
                const transferAction = session.transferAction;
                if (transferAction === 'prepend') activeTarget.prepend(domItem);
                else if (transferAction === 'remove') domItem.remove();
                else if (transferAction) activeTarget.append(domItem);

                DnDManager.dispatch(activeTarget, 'drop', event);
                DnDManager.dispatch(activeTarget, 'dragleave', event);
                DnDManager.dispatch(activeTarget, 'transfer', event);
                DnDManager.dispatch(domItem, 'dragend', event);
                DnDManager.clearSession();
                return;
            }

            // Otherwise — reorder within the reorder zone
            if (order && domItem) {
                if (scope && order.nextIndex !== order.currentIndex) {
                    const siblings = DnDManager.getItemSiblings(domItem);
                    const ref = siblings[order.nextIndex];
                    if (ref) {
                        ref.insertAdjacentElement(order.nextIndex < order.currentIndex ? 'beforebegin' : 'afterend', domItem);
                    }
                }

                DnDManager.dispatch(scope, 'reorder', event);
                DnDManager.dispatch(domItem, 'dragend', event);
                DnDManager.clearSession();
                return;
            }

            DnDManager.dispatch(domItem, 'dragend', event);
            DnDManager.clearSession();
        } finally {
            // Удаляем глобальные слушатели в любом случае — даже если был эксепшн
            if (DnDManager.root) DnDManager.removeGlobalListeners(DnDManager.root);
        }
    }

    static clearSession(): void {
        if (!DnDManager.session) return;
        const session = DnDManager.session;
        const { activeItem, passiveItem, scope, passiveTargets } = session;

        // Stop auto-scroll loop
        if (session.scrollLoopId) {
            cancelAnimationFrame(session.scrollLoopId);
            session.scrollLoopId = 0;
        }

        DnDManager.removeElementState(scope);
        DnDManager.removeElementState(activeItem);
        for (const target of passiveTargets) DnDManager.removeElementState(target);

        // Restore original element (passiveItem is always set — unconditional body clone)
        if (passiveItem) {
            DnDManager.removeElementState(passiveItem);
            passiveItem.style.pointerEvents = '';
            passiveItem.style.touchAction = '';
            passiveItem.style.transition = '';
        }

        // Always remove the body-level visual clone
        activeItem.remove();

        DnDManager.session = null;
    }

    /**
     * Update reorder offsets (data-dnd-reorder="x" | "y") and
     * transfer target detection based on the current pointer position.
     *
     * Extracted from `handlePointerMove` so it can also be called from
     * `scrollLoop` after a scroll delta is applied, keeping reorder
     * offsets and hover targets in sync during auto-scroll.
     *
     * @param clientX Pointer X coordinate (viewport-relative)
     * @param clientY Pointer Y coordinate (viewport-relative)
     * @param originalEvent Optional original PointerEvent used for
     *        dragleave/dragenter dispatch. When omitted (e.g. from
     *        scrollLoop), `session.originalEvent` is used as fallback.
     */
    static updatePointerState(clientX: number, clientY: number, originalEvent?: PointerEvent): void {
        const session = DnDManager.session;
        if (!session) return;

        const { position } = session;
        const ev = originalEvent ?? session.originalEvent;

        // ---- Reorder zone (data-dnd-reorder="x" | "y") ----
        // Reorder permutes the zone's children only while the pointer is
        // inside the zone. Inside the zone we do NOT search for targets or
        // transfer receivers (they may still exist in the scope). Once the
        // pointer leaves the zone, offsets are reset and target detection
        // resumes.
        const order = session.order;
        const inZone = !!session.reorderContainer && (() => {
            const r = session.reorderContainer!.getBoundingClientRect();
            return clientX >= r.left && clientX <= r.right
                && clientY >= r.top && clientY <= r.bottom;
        })();

        if (order && inZone) {
            // In-zone permutation always follows the reorder zone's own axis
            // (not a trigger-level axis, which may differ on purpose).
            const isX = (session.reorderAxis ?? session.axis) === 'x';
            const offset = isX
                ? (position.itemOuterWidth ?? position.itemRect.width)
                : (position.itemOuterHeight ?? position.itemRect.height);
            const eventPos = isX ? clientX : clientY;
            const startPos = isX ? position.startX : position.startY;

            let targetIndex = order.currentIndex;

            if (eventPos > startPos) {
                // Moving right/down
                order.next.forEach(({ elem }, ind) => {
                    const r = elem.getBoundingClientRect();
                    const boundary = isX ? r.left : r.top;
                    elem.style.translate = eventPos > boundary
                        ? (isX ? `-${offset}px 0px` : `0px -${offset}px`)
                        : '0px';
                    if (eventPos > boundary) targetIndex = order.currentIndex + 1 + ind;
                });
                order.prev.forEach(({ elem }) => { elem.style.translate = '0px'; });
            } else {
                // Moving left/up
                order.next.forEach(({ elem }) => { elem.style.translate = '0px'; });
                order.prev.forEach(({ elem }, ind) => {
                    const r = elem.getBoundingClientRect();
                    const boundary = isX ? r.right : r.bottom;
                    elem.style.translate = eventPos < boundary
                        ? (isX ? `${offset}px 0px` : `0px ${offset}px`)
                        : '0px';
                    if (eventPos < boundary) targetIndex = order.currentIndex - (1 + ind);
                });
            }

            order.nextIndex = targetIndex;
        } else {
            // Pointer left the reorder zone (or there is none) — reset offsets
            if (order) {
                for (const { elem } of order.prev) { elem.style.translate = ''; }
                for (const { elem } of order.next) { elem.style.translate = ''; }
                order.nextIndex = order.currentIndex;
            }

            // Transfer detection (outside the reorder zone)
            const targetByXY = document.elementFromPoint(clientX, clientY)
                ?.closest<HTMLElement>(SELECTOR.TARGET) || null;
            const nextTarget = targetByXY && session.passiveTargets.includes(targetByXY) ? targetByXY : null;

            if (nextTarget !== session.activeTarget) {
                // Leave previous
                if (session.activeTarget) {
                    DnDManager.setElementState(session.activeTarget, 'passive');
                    DnDManager.dispatch(session.activeTarget, 'dragleave', ev);
                }
                // Enter new
                session.activeTarget = nextTarget;
                session.transferAction = nextTarget?.getAttribute(ATTR.TRANSFER) || '';
                session.keys.target = nextTarget?.getAttribute(ATTR.TARGET) || '';
                if (nextTarget) {
                    DnDManager.setElementState(nextTarget, 'active');
                    DnDManager.dispatch(nextTarget, 'dragenter', ev);
                }
            }
        }
    }

    /**
     * Check whether the pointer is within the scroll threshold zone of
     * the scroll container. Used to start/stop `scrollLoop` on demand.
     */
    static checkScrollZone(clientX: number, clientY: number): void {
        const session = DnDManager.session;
        if (!session?.scrollContainer || !session.scrollThreshold) return;

        const { scrollContainer, scrollThreshold, scrollSpeed = 10, initialScrollHeight, initialScrollWidth } = session;
        const rect = scrollContainer.getBoundingClientRect();
        const {
            scrollTop, scrollLeft,
            clientHeight, clientWidth,
        } = scrollContainer;

        const canScrollUp = scrollTop > 0;
        const canScrollDown = scrollTop + clientHeight < (initialScrollHeight ?? scrollContainer.scrollHeight);
        const canScrollLeft = scrollLeft > 0;
        const canScrollRight = scrollLeft + clientWidth < (initialScrollWidth ?? scrollContainer.scrollWidth);

        let dy = 0;
        let dx = 0;
        // scroll up
        if (clientY - rect.top < scrollThreshold && clientY < rect.top && canScrollUp) {
            dy = -scrollSpeed * (1 - (clientY - rect.top) / scrollThreshold);
        // scroll down
        } else if (rect.bottom - clientY < scrollThreshold && clientY > rect.bottom && canScrollDown) {
            dy = scrollSpeed * (1 - (rect.bottom - clientY) / scrollThreshold);
        }

        // scroll left
        if (clientX - rect.left < scrollThreshold && clientX > rect.left && canScrollLeft) {
            dx = -scrollSpeed * (1 - (clientX - rect.left) / scrollThreshold);
        // scroll right
        } else if (rect.right - clientX < scrollThreshold && clientX < rect.right && canScrollRight) {
            dx = scrollSpeed * (1 - (rect.right - clientX) / scrollThreshold);
        }

        if (session.scrollLoopId) {
            cancelAnimationFrame(session.scrollLoopId);
            session.scrollLoopId = 0;
        }

        if (dx || dy) {
            session.scrollDx = dx;
            session.scrollDy = dy;
            session.scrollLoopId = requestAnimationFrame(DnDManager.scrollLoop);
        }
    }

    /**
     * Continuous auto-scroll loop, runs on requestAnimationFrame (~60fps)
     */
    static scrollLoop(): void {
        const session = DnDManager.session;
        if (!session || !session.scrollContainer) return;

        const {
            scrollContainer,
            lastPointerX,
            lastPointerY
        } = session;
        const clientX = lastPointerX as number;
        const clientY = lastPointerY as number;

        const dx = session.scrollDx ?? 0;
        const dy = session.scrollDy ?? 0;

        const prevScrollLeft = scrollContainer.scrollLeft;
        const prevScrollTop = scrollContainer.scrollTop;

        scrollContainer.scrollLeft += dx;
        scrollContainer.scrollTop += dy;

        // Measure actual scroll change (browser clamps at boundaries)
        const actualDx = scrollContainer.scrollLeft - prevScrollLeft;
        const actualDy = scrollContainer.scrollTop - prevScrollTop;

        // Apply translate to keep item under cursor during auto-scroll
        // NOTE: offsetX/Y and min/max bounds are NOT adjusted for scroll
        // because the active item is a position:fixed clone (now placed in
        // the item's parent to preserve cascaded styles — see the clone
        // creation note). A `fixed` element does not move when a (non-
        // transformed) ancestor scrolls, so no scroll compensation is needed.
        // Caveat: if an ancestor has `transform`/`filter`/`perspective`, `fixed`
        // becomes `absolute`, and it WILL scroll with the container — see DOCS.md.
        const { activeItem } = session;
        const { x: xval, y: yval } = DnDManager.computeTranslate(session, clientX, clientY);
        // Sync reorder offsets / target hover after scroll delta
        DnDManager.updatePointerState(clientX, clientY);
        activeItem.style.translate = `${xval}px ${yval}px`;

        // Continue the loop
        session.scrollLoopId = requestAnimationFrame(DnDManager.scrollLoop);
    }

    /**
     * Compute the clamped translate offset for the active item within
     * the current scope bounds, respecting the optional axis constraint.
     */
    static computeTranslate(
        session: DragSession,
        clientX: number,
        clientY: number
    ): { x: number; y: number } {
        const { position } = session;
        // Effective axis for the visual clone:
        // - A trigger-level `axis:x|y` always constrains the clone.
        // - The reorder zone's axis only constrains while the pointer is inside the zone;
        let axis: 'x' | 'y' | undefined = session.triggerAxis;
        if (!axis && session.reorderContainer) {
            const r = session.reorderContainer.getBoundingClientRect();
            const inZone = clientX >= r.left && clientX <= r.right
                && clientY >= r.top && clientY <= r.bottom;
            if (inZone) axis = session.reorderAxis;
        }
        let x = 0, y = 0;
        if (!axis || axis !== 'y') {
            const rawX = position.offsetX + clientX - position.startX;
            if (position.minX !== position.maxX) x = Math.max(position.minX, Math.min(rawX, position.maxX));
        }
        if (!axis || axis !== 'x') {
            const rawY = position.offsetY + clientY - position.startY;
            if (position.minY !== position.maxY) y = Math.max(position.minY, Math.min(rawY, position.maxY));
        }
        return { x, y };
    }

    static setElementState(el: HTMLElement | null, state: string): void {
        if (!el) return;
        el.setAttribute(ATTR.STATE, state);
    }

    static removeElementState(el: HTMLElement | null): void {
        if (!el) return;
        el.removeAttribute(ATTR.STATE);
    }

    // events

    /**
     * Dispatch a custom DnD event on an element.
     */
    static dispatch(
        element: HTMLElement | null,
        type: EventType,
        originalEvent: PointerEvent,
        customDetail: object = {}
    ): void {
        if (!element) return;
        const session = DnDManager.session as DragSession;
        const detail: DnDDetail = {
            type,
            trigger: session.trigger,
            activeItem: session.activeItem,
            passiveItem: session.passiveItem,
            scope: session.scope,
            activeTarget: session.activeTarget,
            passiveTargets: session.passiveTargets,
            keys: { ...session.keys },
            originalEvent,
            ...customDetail
        };
        element.dispatchEvent(new CustomEvent(DnDManager.events[type], {
            bubbles: true,
            detail,
        }));
    }

    // listeners

    static listen(type: EventType, listener: DnDEventListener, ref?: HTMLElement) {
        const element = ref || DnDManager.root;
        if (!element) return () => {};
        element.addEventListener(DnDManager.events[type], listener as EventListener);
        return () => element.removeEventListener(DnDManager.events[type], listener as EventListener);
    }
}

// init listeners
DnDManager.init();

// attrs
export const trigger = (params: TriggerParams) => formAttrObj(ATTR.TRIGGER, stringify(params));

// actors
export const getItem = (trigger: HTMLElement) => DnDManager.getItem(trigger);
export const getItemSiblings = (item: HTMLElement) => DnDManager.getItemSiblings(item);
export const getReorderContainer = (item: HTMLElement) => DnDManager.getReorderContainer(item);
export const getScope = (trigger: HTMLElement) => DnDManager.getScope(trigger);
export const getTargets = (trigger: HTMLElement) => DnDManager.getTargets(trigger);

// event listeners
export const onDrag = (listener: DnDEventListener, ref?: HTMLElement) => DnDManager.listen('drag', listener, ref);
export const onDragStart = (listener: DnDEventListener, ref?: HTMLElement) => DnDManager.listen('dragstart', listener, ref);
export const onDragEnd = (listener: DnDEventListener, ref?: HTMLElement) => DnDManager.listen('dragend', listener, ref);
export const onDrop = (listener: DnDEventListener, ref?: HTMLElement) => DnDManager.listen('drop', listener, ref);
export const onDragEnter = (listener: DnDEventListener, ref?: HTMLElement) => DnDManager.listen('dragenter', listener, ref);
export const onDragLeave = (listener: DnDEventListener, ref?: HTMLElement) => DnDManager.listen('dragleave', listener, ref);
export const onReorder = (listener: DnDEventListener, ref?: HTMLElement) => DnDManager.listen('reorder', listener, ref);
export const onTransfer = (listener: DnDEventListener, ref?: HTMLElement) => DnDManager.listen('transfer', listener, ref);

// lifecycle
export const destroy = () => DnDManager.destroy();
export const init = () => DnDManager.init();

// actions
export const moveBy = (item: HTMLElement, delta: { x?: number; y?: number; }) => DnDManager.moveBy(item, delta);
export const moveTo = (item: HTMLElement, translate: { x?: number; y?: number; }) => DnDManager.moveTo(item, translate);
export const reset = (item: HTMLElement) => DnDManager.reset(item);
