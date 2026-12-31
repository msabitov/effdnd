/**
 * EffDnD v5 — Self-confident Drag and Drop
 *
 * HTML:
 *   <div data-dnd-scope="name:board">
 *     <div data-dnd-item="name:card-1">
 *       <span data-dnd-trigger>⠿</span> Card 1
 *     </div>
 *     <div data-dnd-target="action:reorder"></div>
 *   </div>
 *
 * JS:
 *   import { onDrop } from 'effdnd/utils';
 *   onDrop((event) => console.log(event.detail.action));
 */

import type {
    TargetAction,
    Axis,
    BaseDetail,
    EventDetail,
    ItemLocation,
} from './types';
import {
    ACTIONS,
    ATTRS,
    DEFAULTS,
    EVENT,
    PHASES,
    SELECTORS,
    STATES,
    VARS,
} from './constants';
import {
    formatTranslate,
    parsePx,
    parseTranslate,
} from './internal';
import {
    getItem,
    getScope,
    getTargets,
    isDisabled,
    targetParams,
    triggerParams,
} from './utils';
import { adoptStyles } from './styles';

/* ── Constants ── */

/**
 * Manager key
 */
const MANAGER_KEY = Symbol.for(EVENT + '.manager');

const EVENT_READY = 'DOMContentLoaded';
const EVENT_POINTER_DOWN = 'pointerdown';
const EVENT_POINTER_MOVE = 'pointermove';
const EVENT_POINTER_UP = 'pointerup';
const EVENT_POINTER_CANCEL = 'pointercancel';
const EVENT_LOST_CAPTURE = 'lostpointercapture';
const EVENT_KEY_DOWN = 'keydown';
const EVENT_SCROLL = 'scroll';
const KEY_ESCAPE = 'Escape';
const CLONE_POSITION = 'fixed';
const CLONE_BOX_SIZING = 'border-box';
const CLONE_MARGIN = '0';
const CLONE_POINTER_EVENTS = 'none';
const CLONE_Z_INDEX = '9999';
const TAG_INPUT = 'INPUT';
const TAG_TEXTAREA = 'TEXTAREA';
const TAG_SELECT = 'SELECT';
const ZERO_PX = '0px';

/**
 * Form fields copied into the clone
 */
const FORM_FIELDS = 'input, textarea, select';

/**
 * Attributes stripped from the visual clone
 */
const CLONE_STRIP_ATTRS = [
    'id',
    'name',
    'for',
    'form',
    'aria-labelledby',
    'aria-describedby',
    'aria-controls',
    'aria-owns',
    'tabindex',
];

const listenerOptions: AddEventListenerOptions = { capture: true };
const scrollListenerOptions: AddEventListenerOptions = { capture: true, passive: true };

/* ── Local helpers ── */

/**
 * Index of `child` among `parent.children`
 */
const indexOf = (parent: Element, child: Element): number =>
    Array.prototype.indexOf.call(parent.children, child);

/**
 * Clamp `value` into `[min, max]`
 */
const clamp = (value: number, min: number, max: number): number =>
    max < min ? value : Math.max(min, Math.min(value, max));

/**
 * Read numeric CSS variables
 */
const readVars = (element: Element, config: Record<string, number>): Record<string, number> => {
    const style = globalThis.getComputedStyle(element);
    const result: Record<string, number> = {};

    for (const [name, fallback] of Object.entries(config)) {
        result[name] = parsePx(style.getPropertyValue(name)) ?? fallback;
    }

    return result;
};

/**
 * Auto-scroll factor: `-1` at the start edge, `1` at the end edge, `0` outside
 */
const autoScrollFactor = (pos: number, start: number, end: number, threshold: number): number => {
    if (threshold <= 0) return 0;

    let distance: number;
    let direction: number;

    switch (true) {
        case pos < start:
            distance = start - pos;
            direction = -1;
            break;
        case pos > end:
            distance = pos - end;
            direction = 1;
            break;
        case pos - start <= end - pos:
            distance = pos - start;
            direction = -1;
            break;
        default:
            distance = end - pos;
            direction = 1;
    }

    return distance < threshold ? direction * (1 - distance / threshold) : 0;
};

/* ── Local types ── */

type RestorePoint = {
    parent: HTMLElement;
    nextSibling: Node | null;
};

interface DragSession {
    // pointer

    /**
     * Pointer that owns the gesture
     */
    pointerId: number;
    /**
     * Pointer X at `pointerdown`
     */
    pointerDownX: number;
    /**
     * Pointer Y at `pointerdown`
     */
    pointerDownY: number;
    /**
     * Current pointer X
     */
    pointerX: number;
    /**
     * Current pointer Y
     */
    pointerY: number;
    /**
     * Offset from the pointer to the clone centre at `pointerdown`
     */
    grab: { x: number; y: number };

    // actors

    /**
     * Element that started the drag
     */
    trigger: HTMLElement;
    /**
     * Element that owns pointer capture
     */
    captureTarget: HTMLElement;
    /**
     * Element being dragged
     */
    item: HTMLElement;
    /**
     * Visual duplicate that follows the pointer
     */
    clone: HTMLElement;
    /**
     * Scope that owns the item
     */
    scope: HTMLElement;
    /**
     * Targets resolved for the gesture
     */
    targets: HTMLElement[];
    /**
     * Target under the pointer, if any
     */
    activeTarget: HTMLElement | null;

    // session params

    /**
     * Action of the active target
     */
    action: TargetAction | null;
    /**
     * Reorder axis resolved from the target
     */
    reorderAxis: Axis | null;
    /**
     * Axis locked by the trigger
     */
    triggerAxis: Axis | null;
    /**
     * Drag start distance
     */
    threshold: number;
    /**
     * Item rect at `pointerdown`, used to recompute `scopeLimits`
     */
    itemRect: DOMRect;
    /**
     * Scope rect read once per frame
     */
    scopeRect: DOMRect;
    /**
     * Allowed `translate` range so the clone stays inside the scope
     */
    scopeLimits: { minX: number; maxX: number; minY: number; maxY: number };
    /**
     * `translate` already present on the item at `pointerdown`
     */
    initialTranslate: { x: number; y: number };
    /**
     * DOM position to restore on cancel
     */
    restorePoint: RestorePoint;
    /**
     * Item location at `pointerdown`
     */
    startLocation: ItemLocation;
    /**
     * Insertion index inside the active reorder target
     */
    insertIndex: number | null;
    /**
     * `true` once the pointer crossed the threshold
     */
    started: boolean;
    /**
     * `true` once pointer capture was requested
     */
    captured: boolean;
    /**
     * Latest pointer event
     */
    originalEvent: PointerEvent;

    // scroll

    /**
     * Scroll container, if the trigger is inside one
     */
    scrollContainer: HTMLElement | null;
    /**
     * Auto-scroll edge zone
     */
    scrollThreshold: number;
    /**
     * Auto-scroll step per frame
     */
    scrollSpeed: number;
    /**
     * Pending auto-scroll frame
     */
    scrollLoopId: number;

    // frame

    /**
     * Pending `requestAnimationFrame` for the batched per-frame update
     */
    frameId: number;

    // cleanup
    
    /**
     * Inline styles to restore in `cleanup()`
     */
    restore: {
        pointerEvents: string;
        touchAction: string;
        triggerTouchAction: string;
        cursor: string;
    };
}

/* ── Manager ── */

class DnDManager {
    private readonly doc: Document;
    private sleeping = true;
    private session: DragSession | null = null;

    constructor(doc: Document) {
        this.doc = doc;
    }

    /* ── Lifecycle ── */

    get isSleeping(): boolean {
        return this.sleeping;
    }

    /**
     * Stop listening and cancel every live session
     */
    sleep(): void {
        if (this.sleeping) return;
        this.sleeping = true;
        if (this.session) this.finish(this.session, true);
        this.doc.removeEventListener(EVENT_READY, this.onReady);
        this.detachDelegation();
        this.detachListeners();
    }

    /**
     * Start listening
     */
    wakeup(): void {
        if (!this.sleeping) return;
        this.sleeping = false;
        adoptStyles(this.doc);
        if (this.doc.readyState === 'loading') this.doc.addEventListener(EVENT_READY, this.onReady);
        else this.attachDelegation();
    }

    /* ── Trigger delegation ── */

    private attachDelegation(): void {
        this.doc.addEventListener(EVENT_POINTER_DOWN, this.onTriggerDown, true);
    }

    private detachDelegation(): void {
        this.doc.removeEventListener(EVENT_POINTER_DOWN, this.onTriggerDown, true);
    }

    private onReady = (): void => {
        this.doc.removeEventListener(EVENT_READY, this.onReady);
        this.attachDelegation();
    };

    /* ── Global listeners ── */

    private attachListeners(): void {
        this.doc.addEventListener(EVENT_POINTER_MOVE, this.onPointerMove, listenerOptions);
        this.doc.addEventListener(EVENT_POINTER_UP, this.onPointerUp, listenerOptions);
        this.doc.addEventListener(EVENT_POINTER_CANCEL, this.onPointerCancel, listenerOptions);
        this.doc.addEventListener(EVENT_LOST_CAPTURE, this.onLostCapture, listenerOptions);
        this.doc.addEventListener(EVENT_KEY_DOWN, this.onKeyDown, listenerOptions);
        this.doc.addEventListener(EVENT_SCROLL, this.onScroll, scrollListenerOptions);
    }

    private detachListeners(): void {
        this.doc.removeEventListener(EVENT_POINTER_MOVE, this.onPointerMove, listenerOptions);
        this.doc.removeEventListener(EVENT_POINTER_UP, this.onPointerUp, listenerOptions);
        this.doc.removeEventListener(EVENT_POINTER_CANCEL, this.onPointerCancel, listenerOptions);
        this.doc.removeEventListener(EVENT_LOST_CAPTURE, this.onLostCapture, listenerOptions);
        this.doc.removeEventListener(EVENT_KEY_DOWN, this.onKeyDown, listenerOptions);
        this.doc.removeEventListener(EVENT_SCROLL, this.onScroll, scrollListenerOptions);
    }

    /* ── pointerdown ── */

    private onTriggerDown = (event: Event): void => {
        const e = event as PointerEvent;
        const { target, pointerId, clientX, clientY } = e;
        const trigger = (target as Element | null)?.closest?.(SELECTORS.TRIGGER) as HTMLElement | null;

        if (!trigger || e.button !== 0 || isDisabled(trigger) || this.session) return;

        const item = getItem(trigger);
        if (!item || !item.parentElement) return;
        const scope = getScope(trigger);
        if (!scope) return;

        e.preventDefault();

        const { axis = null } = triggerParams(trigger);
        const targets = getTargets(trigger);

        const triggerVars = readVars(trigger, { [VARS.THRESHOLD]: DEFAULTS.THRESHOLD });
        const threshold = triggerVars[VARS.THRESHOLD];

        const scrollContainer = trigger.closest<HTMLElement>(SELECTORS.SCROLL);
        const scrollVars = scrollContainer
            ? readVars(scrollContainer, {
                [VARS.SCROLL_THRESHOLD]: DEFAULTS.SCROLL_THRESHOLD,
                [VARS.SCROLL_SPEED]: DEFAULTS.SCROLL_SPEED,
            })
            : null;
        const scrollThreshold = scrollVars?.[VARS.SCROLL_THRESHOLD] ?? 0;
        const scrollSpeed = scrollVars?.[VARS.SCROLL_SPEED] ?? 0;

        const initialTranslate = parseTranslate(item.style.translate);
        const restorePoint: RestorePoint = {
            parent: item.parentElement,
            nextSibling: item.nextSibling,
        };
        const startLocation: ItemLocation = {
            container: item.parentElement,
            index: indexOf(item.parentElement, item),
        };

        // one layout read for the whole session
        const itemRect = item.getBoundingClientRect();
        const scopeRect = scope.getBoundingClientRect();
        const grab = {
            x: itemRect.left + itemRect.width / 2 - e.clientX,
            y: itemRect.top + itemRect.height / 2 - e.clientY,
        };
        const scopeLimits = this.scopeLimitsForRect(scopeRect, itemRect);

        const clone = this.createClone(item, itemRect);

        const session: DragSession = {
            pointerId,
            trigger,
            captureTarget: this.doc.body ?? this.doc.documentElement,
            item,
            clone,
            scope,
            targets,
            activeTarget: null,
            action: null,
            reorderAxis: null,
            triggerAxis: axis,
            threshold,
            pointerDownX: clientX,
            pointerDownY: clientY,
            pointerX: clientX,
            pointerY: clientY,
            grab,
            itemRect,
            scopeRect,
            scopeLimits,
            initialTranslate,
            restorePoint,
            startLocation,
            insertIndex: null,
            scrollContainer: scrollContainer ?? null,
            scrollThreshold,
            scrollSpeed,
            scrollLoopId: 0,
            frameId: 0,
            started: false,
            captured: false,
            originalEvent: e,
            restore: {
                pointerEvents: item.style.pointerEvents,
                touchAction: item.style.touchAction,
                triggerTouchAction: trigger.style.touchAction,
                cursor: scope.style.cursor,
            },
        };

        const initialTarget = this.targetAt(session, clientX, clientY);
        const initialSetup = this.targetSetup(initialTarget, axis);
        session.activeTarget = initialTarget;
        session.action = initialSetup.action;
        session.reorderAxis = initialSetup.reorderAxis;

        // set styles
        item.style.pointerEvents = 'none';
        item.style.touchAction = 'none';
        // the gesture starts on the trigger, so it is the element
        // whose `touch-action` decides whether the browser scrolls instead of dragging
        trigger.style.touchAction = 'none';
        scope.style.cursor = 'grabbing';
        this.setState(item, STATES.PASSIVE);
        for (const target of targets) this.setState(target, STATES.PASSIVE);
        this.setState(scope, this.scopeStateAt(scopeRect, clientX, clientY));
        if (initialTarget) this.setState(initialTarget, STATES.ACTIVE);

        this.session = session;
        this.attachListeners();
        this.emitDragStart(session);
    };

    /* ── pointermove ── */

    /**
     * Session owned by the pointer that fired the event
     */
    private sessionFor(e: PointerEvent): DragSession | null {
        return this.session?.pointerId === e.pointerId ? this.session : null;
    }

    /**
     * Store the latest pointer position and event
     */
    private trackPointer(session: DragSession, e: PointerEvent): void {
        session.pointerX = e.clientX;
        session.pointerY = e.clientY;
        session.originalEvent = e;
    }

    private onPointerMove = (event: Event): void => {
        const e = event as PointerEvent;
        const session = this.sessionFor(e);
        if (!session) return;

        this.trackPointer(session, e);

        if (!session.captured) {
            session.captured = true;
            try {
                session.captureTarget.setPointerCapture(e.pointerId);
            } catch {
                /* synthetic events have no active pointer */
            }
        }

        if (!session.started) {
            const dx = e.clientX - session.pointerDownX;
            const dy = e.clientY - session.pointerDownY;
            if (Math.hypot(dx, dy) < session.threshold) return;
            session.started = true;
            this.startTarget(session);
        }

        this.scheduleFrame(session);
    };

    /**
     * Reads first, writes last
     */
    private updateFrame(session: DragSession): void {
        session.scopeRect = session.scope.getBoundingClientRect();
        this.updateScopeState(session);
        this.updateTarget(session);
        this.updateReorder(session);
        this.updateClone(session);
    }

    /**
     * Batch the per-frame work into a single `requestAnimationFrame`
     */
    private scheduleFrame(session: DragSession): void {
        if (session.frameId !== 0) return;
        session.frameId = requestAnimationFrame(() => {
            session.frameId = 0;
            if (this.session !== session) return;
            this.updateFrame(session);
            this.emitDrag(session);
            this.updateScroll(session);
        });
    }

    /**
     * Apply the pending frame synchronously before a drop is committed
     */
    private flushFrame(session: DragSession): void {
        const pending = session.frameId !== 0;
        if (pending) {
            cancelAnimationFrame(session.frameId);
            session.frameId = 0;
        }
        if (!session.started) return;
        this.updateFrame(session);
        if (pending) this.emitDrag(session);
    }

    /* ── pointerup / cancel ── */

    private onPointerUp = (event: Event): void => {
        const e = event as PointerEvent;
        const session = this.sessionFor(e);
        if (!session) return;
        e.preventDefault();
        this.trackPointer(session, e);
        this.flushFrame(session);
        this.finish(session, false);
    };

    private onPointerCancel = (event: Event): void => {
        const e = event as PointerEvent;
        const session = this.sessionFor(e);
        if (!session) return;
        this.finish(session, true);
    };

    /**
     * Capture is lost when the capture target leaves the document
     */
    private onLostCapture = (event: Event): void => {
        const e = event as PointerEvent;
        const session = this.sessionFor(e);
        if (!session || e.target !== session.captureTarget) return;
        this.finish(session, true);
    };

    /* ── Escape ── */

    /**
     * Escape cancels every live session
     * @description
     * `keydown` auto-repeats while the key is held, so only the first press is handled
     */
    private onKeyDown = (event: Event): void => {
        const e = event as KeyboardEvent;
        if (e.key !== KEY_ESCAPE || e.repeat || !this.session) return;
        e.preventDefault();
        this.finish(this.session, true);
    };

    /* ── Clone ── */

    private createClone(item: HTMLElement, rect: DOMRect): HTMLElement {
        const clone = item.cloneNode(true) as HTMLElement;

        // `inert` is optional: without it the clone stays focusable,
        // but `aria-hidden` and `pointer-events: none` still apply
        if ('inert' in clone) clone.inert = true;
        clone.setAttribute('aria-hidden', 'true');
        for (const name of CLONE_STRIP_ATTRS) clone.removeAttribute(name);
        clone.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
        // the clone is a visual duplicate: `[data-dnd-item][data-dnd-state="active"]`.
        clone.setAttribute(ATTRS.STATE, STATES.ACTIVE);
        this.syncFormState(item, clone);
        // styles
        const style = clone.style;
        style.position = CLONE_POSITION;
        // `getBoundingClientRect()` is the border box,
        // while `width`/`height` are the content box by default
        style.boxSizing = CLONE_BOX_SIZING;
        style.width = `${rect.width}px`;
        style.height = `${rect.height}px`;
        style.margin = CLONE_MARGIN;
        style.pointerEvents = CLONE_POINTER_EVENTS;
        style.zIndex = CLONE_Z_INDEX;
        style.translate = ZERO_PX;
        style.top = ZERO_PX;
        style.left = ZERO_PX;

        (item.parentElement ?? this.doc.body ?? this.doc.documentElement).appendChild(clone);

        const origin = clone.getBoundingClientRect();
        style.top = `${rect.top - origin.top}px`;
        style.left = `${rect.left - origin.left}px`;
        return clone;
    }

    /**
     * Copy live form state into the clone, `cloneNode()` keeps only attributes
     */
    private syncFormState(source: HTMLElement, clone: HTMLElement): void {
        const from = source.querySelectorAll(FORM_FIELDS);
        const to = clone.querySelectorAll(FORM_FIELDS);
        const length = Math.min(from.length, to.length);
        for (let i = 0; i < length; i++) {
            const elementFrom = from[i];
            const elementTo = to[i];
            if (elementFrom.tagName === TAG_INPUT && elementTo.tagName === TAG_INPUT) {
                const input = elementFrom as HTMLInputElement;
                // a file input rejects any assignment to `value`
                if (input.type === 'file') continue;
                (elementTo as HTMLInputElement).value = input.value;
                (elementTo as HTMLInputElement).checked = input.checked;
            } else if (elementFrom.tagName === TAG_TEXTAREA && elementTo.tagName === TAG_TEXTAREA) {
                (elementTo as HTMLTextAreaElement).value = (elementFrom as HTMLTextAreaElement).value;
            } else if (elementFrom.tagName === TAG_SELECT && elementTo.tagName === TAG_SELECT) {
                (elementTo as HTMLSelectElement).selectedIndex = (elementFrom as HTMLSelectElement).selectedIndex;
            }
        }
    }

    /* ── Per-move updates ── */

    /**
     * Pointer delta since `pointerdown` constrained by `triggerAxis`
     */
    private dragDelta(session: DragSession): { x: number; y: number } {
        let x = session.pointerX - session.pointerDownX;
        let y = session.pointerY - session.pointerDownY;
        if (session.triggerAxis === 'x') y = 0;
        if (session.triggerAxis === 'y') x = 0;
        return { x, y };
    }

    /**
     * Viewport centre of the visual clone
     */
    private cloneCenter(session: DragSession): { x: number; y: number } {
        const { x, y } = this.dragDelta(session);
        return {
            x: session.pointerDownX + session.grab.x + x,
            y: session.pointerDownY + session.grab.y + y,
        };
    }

    /**
     * `translate` range that keeps a clone of `itemRect` inside `scopeRect`
     */
    private scopeLimitsForRect(
        scopeRect: DOMRect,
        itemRect: DOMRect,
    ): { minX: number; maxX: number; minY: number; maxY: number } {
        return {
            minX: scopeRect.left - itemRect.left,
            maxX: scopeRect.right - itemRect.right,
            minY: scopeRect.top - itemRect.top,
            maxY: scopeRect.bottom - itemRect.bottom,
        };
    }

    /**
     * Re-read the scope rect and recompute the clamp range
     */
    private refreshScopeLimits(session: DragSession): void {
        session.scopeRect = session.scope.getBoundingClientRect();
        session.scopeLimits = this.scopeLimitsForRect(session.scopeRect, session.itemRect);
    }

    /**
     * `dragDelta` clamped so the clone stays inside the scope
     */
    private clampedDelta(session: DragSession): { x: number; y: number } {
        const delta = this.dragDelta(session);
        const { minX, maxX, minY, maxY } = session.scopeLimits;
        return {
            x: session.triggerAxis === 'y' ? delta.x : clamp(delta.x, minX, maxX),
            y: session.triggerAxis === 'x' ? delta.y : clamp(delta.y, minY, maxY),
        };
    }

    private updateClone(session: DragSession): void {
        session.clone.style.translate = formatTranslate(this.clampedDelta(session));
    }

    /**
     * Scope state for a pointer position
     */
    private scopeStateAt(rect: DOMRect, x: number, y: number): string {
        const inside = x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
        return inside ? STATES.ACTIVE : STATES.PASSIVE;
    }

    private updateScopeState(session: DragSession): void {
        const state = this.scopeStateAt(session.scopeRect, session.pointerX, session.pointerY);
        if (session.scope.getAttribute(ATTRS.STATE) !== state) this.setState(session.scope, state);
    }

    private targetSetup(
        target: HTMLElement | null,
        axis: Axis | null,
    ): { action: TargetAction | null; reorderAxis: Axis | null } {
        const params = target ? targetParams(target) : null;
        return params?.action !== ACTIONS.REORDER ?
            { action: params?.action ?? null, reorderAxis: null } :
            { action: params.action, reorderAxis: axis ?? params.axis ?? 'y' };
    }

    private startTarget(session: DragSession): void {
        const next = this.targetAt(session, session.pointerX, session.pointerY);
        if (next === session.activeTarget) {
            if (next) this.emitDragEnter(session, next);
            return;
        }

        if (session.activeTarget) this.resetTarget(session, session.activeTarget);
        session.activeTarget = null;
        session.action = null;
        session.reorderAxis = null;
        this.updateTarget(session);
    }

    private updateTarget(session: DragSession): void {
        const next = this.targetAt(session, session.pointerX, session.pointerY);
        if (next === session.activeTarget) return;

        const previous = session.activeTarget;
        if (previous) {
            this.resetTarget(session, previous);
            this.emitDragLeave(session, previous);
        }

        const setup = this.targetSetup(next, session.triggerAxis);
        session.activeTarget = next;
        session.action = setup.action;
        session.reorderAxis = setup.reorderAxis;

        if (next) {
            this.setState(next, STATES.ACTIVE);
            this.emitDragEnter(session, next);
        }
    }

    private updateReorder(session: DragSession): void {
        const target = session.activeTarget;
        if (!target || session.action !== ACTIONS.REORDER) {
            session.insertIndex = null;
            return;
        }

        const isX = session.reorderAxis === 'x';
        const center = this.cloneCenter(session);
        const pos = isX ? center.x : center.y;
        // every element child except the item itself and the visual clone
        const children = Array.from(target.children).filter(
            child => child !== session.item && child !== session.clone,
        ) as HTMLElement[];

        let insertIndex = 0;
        for (const child of children) {
            const rect = child.getBoundingClientRect();
            const center = isX ? rect.left + rect.width / 2 : rect.top + rect.height / 2;
            if (center < pos) insertIndex++;
        }
        session.insertIndex = insertIndex;

        const ref = children[insertIndex] ?? null;
        let next: Element | null = session.item.nextElementSibling;
        if (next === session.clone) next = next.nextElementSibling;
        if (session.item.parentElement !== target || next !== ref) target.insertBefore(session.item, ref);
    }

    /* ── Auto-scroll ── */

    private updateScroll(session: DragSession): void {
        if (!session.scrollContainer || session.scrollLoopId) return;
        session.scrollLoopId = requestAnimationFrame(() => {
            session.scrollLoopId = 0;
            if (this.session !== session) return;
            else if (this.scrollStep(session)) this.updateScroll(session);
        });
    }

    private scrollStep(session: DragSession): boolean {
        const container = session.scrollContainer;
        if (!container) return false;

        const rect = container.getBoundingClientRect();
        const threshold = session.scrollThreshold;
        const speed = session.scrollSpeed;
        const fy = autoScrollFactor(session.pointerY, rect.top, rect.bottom, threshold);
        const fx = autoScrollFactor(session.pointerX, rect.left, rect.right, threshold);

        let dy = 0;
        let dx = 0;
        if (fy < 0 && container.scrollTop > 0) dy = speed * fy;
        else if (fy > 0 && container.scrollTop + container.clientHeight < container.scrollHeight) dy = speed * fy;

        if (fx < 0 && container.scrollLeft > 0) dx = speed * fx;
        else if (fx > 0 && container.scrollLeft + container.clientWidth < container.scrollWidth) dx = speed * fx;

        if (!dx && !dy) return false;

        container.scrollLeft += dx;
        container.scrollTop += dy;
        this.refreshScopeLimits(session);
        this.updateScopeState(session);
        this.updateTarget(session);
        this.updateReorder(session);
        this.updateClone(session);
        return true;
    }

    /**
     * Any scroll, anywhere, moves the scope under the fixed clone
     */
    private onScroll = (): void => {
        const session = this.session;
        if (!session) return;
        this.refreshScopeLimits(session);
        this.updateScopeState(session);
        this.updateClone(session);
    };

    /* ── Target resolution ── */

    private targetAt(session: DragSession, x: number, y: number): HTMLElement | null {
        for (const node of this.doc.elementsFromPoint(x, y)) {
            if (session.item.contains(node) || session.clone.contains(node)) continue;
            const target = node.closest(SELECTORS.TARGET) as HTMLElement | null;
            if (target && session.targets.includes(target)) return target;
        }

        // hit-testing misses a target that extends beyond the viewport edge
        // and a target with `pointer-events: none`
        let best: HTMLElement | null = null;
        for (const target of session.targets) {
            const rect = target.getBoundingClientRect();
            if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) continue;
            best = target;
        }
        return best;
    }

    /* ── Commit / cancel ── */

    private finish(session: DragSession, canceled: boolean): void {
        if (this.session !== session) return;
        this.session = null;

        if (session.frameId) {
            cancelAnimationFrame(session.frameId);
            session.frameId = 0;
        }

        if (session.scrollLoopId) {
            cancelAnimationFrame(session.scrollLoopId);
            session.scrollLoopId = 0;
        }

        const previous = session.activeTarget;
        // the session is the single source of truth
        const target = canceled || !session.started ? null : session.activeTarget;
        const shouldCancel = canceled || !session.started || (session.targets.length > 0 && !target);

        if (shouldCancel) {
            this.restorePosition(session);
            if (previous && session.started) {
                this.resetTarget(session, previous);
                this.emitDragLeave(session, previous);
            }
            session.activeTarget = null;
            session.action = null;
            session.insertIndex = null;
            this.emitDragEnd(session, true);
        } else {
            // the drag leaves the target on drop as well
            if (previous) this.emitDragLeave(session, previous);
            // a `dragleave` handler may detach the target
            if (!target?.isConnected) {
                this.restorePosition(session);
                session.activeTarget = null;
                session.action = null;
                session.insertIndex = null;
                this.emitDragEnd(session, true);
            } else {
                this.commit(session, target, session.action);
                this.emitDrop(session, target);
                this.emitDragEnd(session, false);
            }
        }

        this.cleanup(session);
    }

    private commit(session: DragSession, target: HTMLElement | null, action: TargetAction | null): void {
        const item = session.item;
        switch (action) {
            case ACTIONS.APPEND:
                target?.append(item);
                break;
            case ACTIONS.PREPEND:
                target?.prepend(item);
                break;
            case ACTIONS.REMOVE:
                item.remove();
                break;
            case ACTIONS.KEEP:
                const delta = this.clampedDelta(session);
                item.style.translate = formatTranslate({
                    x: session.initialTranslate.x + delta.x,
                    y: session.initialTranslate.y + delta.y,
                });
                break;
            default:
                break;
        }
    }

    /**
     * Put the item back where it was at `pointerdown`
     */
    private restorePosition(session: DragSession): void {
        const { parent, nextSibling } = session.restorePoint;
        if (nextSibling && nextSibling.parentNode === parent) parent.insertBefore(session.item, nextSibling);
        else parent.appendChild(session.item);
    }

    private cleanup(session: DragSession): void {
        this.removeState(session.scope);
        this.removeState(session.item);
        for (const target of session.targets) this.removeState(target);
        if (session.activeTarget) this.removeState(session.activeTarget);

        session.item.style.pointerEvents = session.restore.pointerEvents;
        session.item.style.touchAction = session.restore.touchAction;
        session.trigger.style.touchAction = session.restore.triggerTouchAction;
        session.scope.style.cursor = session.restore.cursor;
        session.clone.remove();

        this.detachListeners();
    }

    /* ── Events ── */

    private getBaseEventDetail(session: DragSession): BaseDetail {
        return {
            pointerId: session.pointerId,
            trigger: session.trigger,
            item: session.item,
            scope: session.scope,
            from: session.startLocation,
            originalEvent: session.originalEvent,
        };
    }

    /**
     * Element that can still receive a bubbling event after the commit
     * @description
     * `action:remove` detaches the item before `dragend` is emitted,
     * so the event has to be addressed to the nearest ancestor
     * that is still in the document
     */
    private eventHost(session: DragSession): Element {
        return session.item.isConnected ?
            session.item :
            session.restorePoint.parent.isConnected ?
                session.restorePoint.parent :
                session.scope.isConnected ?
                    session.scope :
                    this.doc.body ?? this.doc.documentElement;
    }

    private dispatch(element: Element | null, detail: EventDetail): void {
        element?.dispatchEvent(new CustomEvent(EVENT, { bubbles: true, detail }));
    }

    private emitDragStart(session: DragSession): void {
        this.dispatch(session.item, {
            ...this.getBaseEventDetail(session),
            type: PHASES.DRAG_START,
            clone: session.clone,
        });
    }

    private emitDrag(session: DragSession): void {
        this.dispatch(session.item, {
            ...this.getBaseEventDetail(session),
            type: PHASES.DRAG,
            clone: session.clone,
            target: session.activeTarget,
            action: session.action,
            slot: session.insertIndex,
        });
    }

    private emitDragEnter(session: DragSession, target: HTMLElement): void {
        this.dispatch(target, {
            ...this.getBaseEventDetail(session),
            type: PHASES.DRAG_ENTER,
            clone: session.clone,
            target,
            action: session.action,
        });
    }

    private emitDragLeave(session: DragSession, target: HTMLElement): void {
        this.dispatch(target, {
            ...this.getBaseEventDetail(session),
            type: PHASES.DRAG_LEAVE,
            clone: session.clone,
            target,
            action: session.action,
        });
    }

    private emitDrop(session: DragSession, target: HTMLElement | null): void {
        this.dispatch(target ?? this.eventHost(session), {
            ...this.getBaseEventDetail(session),
            type: PHASES.DROP,
            clone: session.clone,
            target,
            action: session.action,
            slot: session.insertIndex,
            to: this.positionOf(session.item, session.clone),
        });
    }

    private emitDragEnd(session: DragSession, canceled: boolean): void {
        this.dispatch(this.eventHost(session), {
            ...this.getBaseEventDetail(session),
            type: PHASES.DRAG_END,
            clone: session.clone,
            target: session.activeTarget,
            action: session.action,
            slot: session.insertIndex,
            to: canceled ? null : this.positionOf(session.item, session.clone),
            canceled,
        });
    }

    /**
     * Position of an element among its parent's children (skipping the clone)
     */
    private positionOf(element: HTMLElement, clone: HTMLElement): ItemLocation | null {
        const parent = element.parentElement;
        if (!parent) return null;
        let index = 0;
        for (const child of [...parent.children]) {
            if (child === element) break;
            else if (child === clone) continue;
            else index++;
        }
        return { container: parent, index };
    }

    /* ── State helpers ── */

    private setState(element: Element, state: string): void {
        element.setAttribute(ATTRS.STATE, state);
    }

    private removeState(element: Element | null): void {
        if (element) element.removeAttribute(ATTRS.STATE);
    }

    /**
     * Returns a target to its in-drag state
     * @description
     * Targets stay `passive` for the whole gesture,
     * so leaving one must not strip the attribute — only the highlight changes.
     * An element that is no longer part of the resolved set is cleaned up completely.
     */
    private resetTarget(session: DragSession, element: HTMLElement): void {
        if (session.targets.includes(element)) this.setState(element, STATES.PASSIVE);
        else this.removeState(element);
    }
}

const globalThisRef = globalThis as unknown as Record<symbol, DnDManager | undefined>;

const create = (): DnDManager | null => {
    if (typeof document === 'undefined') return null;
    if (!globalThisRef[MANAGER_KEY]) globalThisRef[MANAGER_KEY] = new DnDManager(document);
    return globalThisRef[MANAGER_KEY];
};

const globalManager = create();

/* ── Public API ── */

/**
 * Stop listening and cancel every live session
 */
export const sleep = (): void => globalManager?.sleep();

/**
 * Start listening
 */
export const wakeup = (): void => globalManager?.wakeup();

/**
 * `true` while the manager is not listening
 */
export const isSleeping = (): boolean => globalManager?.isSleeping ?? true;

/* ── Auto-start ── */

globalManager?.wakeup();
