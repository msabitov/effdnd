/**
 * EffDnD v5 — public types
 */

/**
 * Drag axis
 */
export type Axis = 'x' | 'y';

/**
 * Target action applied on `pointerup`
 */
export type TargetAction =
    | 'append'
    | 'prepend'
    | 'remove'
    | 'reorder'
    | 'keep';

/**
 * Item params
 * @description
 * Should be inside the value of a `data-dnd-item` attribute
 */
export type ItemParams = {
    /**
     * Item name
     */
    name?: string;
};

/**
 * Scope params
 * @description
 * Should be inside the value of a `data-dnd-scope` attribute
 */
export type ScopeParams = {
    /**
     * Scope name
     */
    name?: string;
};

/**
 * Target params
 * @description
 * Should be inside the value of a `data-dnd-target` attribute
 */
export type TargetParams =
    {
        /**
         * Target action applied on `pointerup`
         */
        action: 'reorder';
        /**
         * Target name
         */
        name?: string;
        /**
         * Reorder axis
         */
        axis?: Axis;
    } | {
        /**
         * Target action applied on `pointerup`
         */
        action?: Exclude<TargetAction, 'reorder'>;
        /**
         * Target name
         */
        name?: string;
    };

/**
 * Trigger params
 * @description
 * Should be inside the value of a `data-dnd-trigger` attribute
 */
export type TriggerParams = {
    /**
     * Drag item name
     */
    item?: string;
    /**
     * Drag scope name
     */
    scope?: string;
    /**
     * Drag target name/names
     */
    target?: string | string[];
    /**
     * Drag axis
     */
    axis?: Axis;
};

/**
 * The location of a drag item within the DOM tree
 */
export type ItemLocation = {
    container: HTMLElement;
    index: number;
};

/**
 * Fields shared by every event
 */
export type BaseDetail = {
    /**
     * Pointer id
     */
    pointerId: number;
    /**
     * Trigger element
     */
    trigger: HTMLElement;
    /**
     * Item element
     */
    item: HTMLElement;
    /**
     * Scope element
     */
    scope: HTMLElement;
    /**
     * Where the item was when the drag started
     */
    from: ItemLocation;
    /**
     * The pointer event that caused the transition
     */
    originalEvent: PointerEvent;
};

/**
 * `dragstart` event detail
 */
export type DragStartDetail = BaseDetail & {
    type: 'dragstart';
    /**
     * Visual clone
     */
    clone: HTMLElement;
};

/**
 * `drag` event detail
 */
export type DragDetail = BaseDetail & {
    type: 'drag';
    /**
     * Visual clone
     */
    clone: HTMLElement;
    /**
     * Target under the pointer
     */
    target: HTMLElement | null;
    /**
     * Action of the target under the pointer
     */
    action: TargetAction | null;
    /**
     * Insertion slot inside the target
     * @description
     * `null` when there is none
     */
    slot: number | null;
};

/**
 * `dragenter` event detail
 */
export type DragEnterDetail = BaseDetail & {
    type: 'dragenter';
    /**
     * Visual clone
     */
    clone: HTMLElement;
    /**
     * The target that was entered
     */
    target: HTMLElement;
    /**
     * Action of the entered target
     */
    action: TargetAction | null;
};

/**
 * `dragleave` event detail
 */
export type DragLeaveDetail = BaseDetail & {
    type: 'dragleave';
    /**
     * Visual clone
     */
    clone: HTMLElement;
    /**
     * The target that was left
     */
    target: HTMLElement;
    /**
     * Action of the left target
     */
    action: TargetAction | null;
};

/**
 * `drop` event detail
 */
export type DropDetail = BaseDetail & {
    type: 'drop';
    /**
     * Visual clone
     */
    clone: HTMLElement;
    /**
     * Target that received the item
     * @description
     * `null` when the drop landed outside
     */
    target: HTMLElement | null;
    /**
     * Committed action
     */
    action: TargetAction | null;
    /**
     * Insertion slot inside the target
     * @description
     * `null` when there is none
     */
    slot: number | null;
    /**
     * Where the item landed
     * @description
     * `null` when the item is no longer in the document,
     * which is the case for `action:remove`
     */
    to: ItemLocation | null;
};

/**
 * `dragend` event detail
 */
export type DragEndDetail = BaseDetail & {
    type: 'dragend';
    /**
     * Visual clone
     */
    clone: HTMLElement;
    /**
     * Target that received the item
     * @description
     * `null` when the drag was canceled or landed outside every target
     */
    target: HTMLElement | null;
    /**
     * Committed action
     */
    action: TargetAction | null;
    /**
     * Insertion slot inside the target
     * @description
     * `null` when there is none
     */
    slot: number | null;
    /**
     * Where the item landed
     * @description
     * `null` when the drag was canceled or the item left the document,
     * which is the case for `action:remove`
     */
    to: ItemLocation | null;
    /**
     * `true` when the drag was canceled
     */
    canceled: boolean;
};

/**
 * Drag and Drop event detail
 * @description
 * A discriminated union: narrow by `detail.type` to get the exact shape
 */
export type EventDetail =
    | DragStartDetail
    | DragDetail
    | DragEnterDetail
    | DragLeaveDetail
    | DropDetail
    | DragEndDetail;

/**
 * Drag and Drop event
 */
export interface Event<T extends EventDetail = EventDetail> extends CustomEvent<T> {}

/**
 * Drag and Drop event listener
 */
export type EventListener<T extends EventDetail = EventDetail> = (event: Event<T>) => void;

declare global {
    interface DocumentEventMap {
        effdnd: Event;
    }
    interface HTMLElementEventMap {
        effdnd: Event;
    }
    interface WindowEventMap {
        effdnd: Event;
    }
}
