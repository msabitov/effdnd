/**
 * EffDnD v5 global build
 *
 * For pages without a bundler:
 *   <script type="module" src="https://unpkg.com/effdnd/dist/global.js"></script>
 *   <script type="module">effdnd.onDrop(event => console.log(event.detail.action));</script>
 */

import { isSleeping, sleep, wakeup } from './index';
import {
    disabledAttrs,
    getItem,
    getItemPeers,
    getScope,
    getTargets,
    isDisabled,
    itemAttrs,
    itemParams,
    moveBy,
    moveTo,
    onDrag,
    onDragEnd,
    onDragEnter,
    onDragLeave,
    onDragStart,
    onDrop,
    reset,
    scopeAttrs,
    scopeParams,
    targetAttrs,
    targetParams,
    triggerAttrs,
    triggerParams,
} from './utils';

const api = {
    /* listener state */
    sleep,
    wakeup,
    isSleeping,
    /* attribute helpers */
    triggerAttrs,
    targetAttrs,
    itemAttrs,
    scopeAttrs,
    disabledAttrs,
    /* attribute parsers */
    itemParams,
    scopeParams,
    triggerParams,
    targetParams,
    /* actors */
    getItem,
    getScope,
    getTargets,
    getItemPeers,
    isDisabled,
    /* actions */
    moveBy,
    moveTo,
    reset,
    /* events */
    onDragStart,
    onDrag,
    onDragEnter,
    onDragLeave,
    onDrop,
    onDragEnd,
};

export type EffDndGlobal = typeof api;

declare global {
    // eslint-disable-next-line no-var
    var effdnd: EffDndGlobal | undefined;
}

globalThis.effdnd ??= api;
