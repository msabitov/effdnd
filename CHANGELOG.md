# Changelog

All notable changes to [EffDND](https://github.com/msabitov/effdnd) are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [5.0.2] - 2027-01-02

### Fixed

- styles are no longer lost when the browser exposes `CSSStyleSheet` but throws on `new` — the `<style>` fallback now runs
- the `<style>` fallback no longer fails when `document.head` is missing

### Changed

- the browser baseline is documented via caniuse instead of hard-coded version numbers

## [5.0.1] - 2026-12-31

### Fixed

- a bug with touch events handling (tests added)

### Changed

- increased the branches threshold in the Vitest configuration
- minor README edits

## [5.0.0] - 2026-12-30

### Added
- `action:keep` — a target action that leaves the item where it was dropped
- `effdnd/global` — a global `effdnd` object for pages without a bundler
- `effdnd/utils` — DOM-free helpers, attribute readers and phase subscriptions
- `effdnd/types` — public types only
- `effdnd/constants` — public constants
- lifecycle API: `sleep()`, `wakeup()`, `isSleeping()`
- `data-dnd-styled` — opt-in built-in look for the element that carries it and its whole subtree

### Changed

**Structure**
- **breaking:** the root entry exports only the lifecycle API; helpers moved to `effdnd/utils`, constants to `effdnd/constants`, types to `effdnd/types`
- **breaking:** `init()` / `destroy()` are removed — the manager is always on; use `sleep()` / `wakeup()` instead
- **breaking:** `trigger()` is renamed to `triggerAttrs()`; `targetAttrs()`, `itemAttrs()`, `scopeAttrs()`, `disabledAttrs()` are added
- **breaking:** `getItemSiblings()` is renamed to `getItemPeers()`; `getReorderContainer()` is removed

**Functionality**
- **breaking:** a single `effdnd` event replaces all previous events; the phase lives in `detail.type`, and the subscriptions are `onDragStart`, `onDrag`, `onDragEnter`, `onDragLeave`, `onDrop`, `onDragEnd`; `onReorder` and `onTransfer` are removed
- **breaking:** `detail` is a discriminated union per phase
- **breaking:** attribute values use `name:` — `data-dnd-item="name:1"`, `data-dnd-scope="name:todo"`, `data-dnd-target="action:append;name:trash"`
- **breaking:** `data-dnd-reorder` and `data-dnd-transfer` are replaced by `data-dnd-target="action:..."` with `append`, `prepend`, `remove`, `reorder`, `keep`
- **breaking:** `target:` in a trigger matches exact names; a comma-separated list selects several targets
- **breaking:** `data-dnd-disabled` disables the element that carries it and is inherited by the whole subtree, so it applies to every role
- **breaking:** a missing named scope resolves to `null` instead of the document root

**Styles**
- **breaking:** `effdnd/style.css` is removed — styles are injected automatically on import
- **breaking:** the built-in look is no longer applied by default; `touch-action: none` still applies to every trigger
- **breaking:** tuning moved from attributes (`data-dnd-transition`, `dist:`, `data-dnd-scroll="threshold:..;speed:.."`) to the `--effdnd-*` CSS variables; the default drag threshold is 4px
- **breaking:** built-in trigger icons are removed

## [4.0.1] - 2026-08-17

### Added
- added code coverage config
- added CHANGELOG
- added tests (checking server behavior, trigger active distance, etc.)

### Fixed
- typos in README have been corrected

### Changed
- dependencies updated

## [4.0.0] - 2026-08-16

### Added
- package types and exports updated (`exports`, `sideEffects`, `types`)
- CSS type declarations shipped to dist (`style.css.d.ts`)

### Changed
- migrate to a static DnDManager-based architecture
- move all pointer-event, overlay and reorder logic into a single `DnDManager` class with static handlers
- initialize via `DnDManager.init()` with a `MutationObserver` for dynamic elements and a safe SSR guard
- full lifecycle: `init` / `observe` / `destroy` / `removeGlobalListeners`
- rework public API helpers: `trigger`, `getItem`, `moveBy`, `moveTo`, `reset`, `getScope`, `getTargets`, `onDrag` / `onDragStart` / ... `onReorder` / `onTransfer`

## [3.1.0] - 2026-04-20

### Added
- the `use` script now declares web components and stores the result of the `useDnD` function call in a global `effdnd` variable, so that the library can be used when rendering on the server (README description updated)
- `btn` attribute added to `effdnd-trigger`, it allows to set the only mouse button that will trigger events

### Changed
- trigger inner SVG icons have been minified

## [3.0.0] - 2026-02-28

### Added
- role mode attributes added (`item-mode`, `target-mode`, `scope-mode`); they allow to specify actor's behavior (tests added)
- element with `scope` role can influence the `transition` property of nested items via `scope-dur`, `scope-del` and `scope-tf` attributes (test updated)

### Changed
- trigger's `clone` attribute has been removed, now it is implemented as `item-role='keep'` (test updated)
- `useDnD` now doesn't take arguments
- roles' state default styles modified
- the README file has been updated

## [2.1.0] - 2025-12-21

### Added
- `effdnd-trigger` can now use the `clone` attribute to animate the drag of a clone instead of the actual element

### Changed
- the README file has been updated
- the code has been refactored

## [2.0.0] - 2025-11-22

### Changed
- the library now uses two web components instead of data attributes to manage the drag-and-drop process
- element styles can be cancelled or customized in custom CSS
- docs updated

## [1.0.3] - 2025-10-12

### Fixed
- logo's and site's URLs fixed

## [1.0.2] - 2025-10-04

### Added
- Svelte example link added to README
- GitHub mirror link added to README

### Fixed
- fixed bug with `unobserve` handler — callback is the first argument, element argument is optional

### Changed
- types refactored
- doc site link changed

## [1.0.1] - 2025-07-25

### Added
- `keys` field added to DnD `event.detail`
- React example link added to README

### Changed
- drag condition simplified — item can be moved without accessible drop areas now
- drag start can be triggered by nested element event

## [1.0.0] - 2025-07-17

- Initial release of the library.

---

[5.0.2]: https://github.com/msabitov/effdnd
[5.0.1]: https://github.com/msabitov/effdnd/commit/83a03670090f121ec17e965dab80954d500c1781
[5.0.0]: https://github.com/msabitov/effdnd/commit/ed0c4c9267dde2bd0b47420cf8a6096be0a42059
[4.0.1]: https://github.com/msabitov/effdnd/commit/bcce22a93f8300445111b91934fb494780747178
[4.0.0]: https://github.com/msabitov/effdnd/commit/7c2a928a63296fa167aa4da4825d4b72cbf4ba7b
[3.1.0]: https://github.com/msabitov/effdnd/commit/079379229eeb6aef04492b9d7019a5440f3efb42
[3.0.0]: https://github.com/msabitov/effdnd/commit/aaed371ca9222e3a32ca9c0aad08113c38742ce8
[2.1.0]: https://github.com/msabitov/effdnd/commit/4212fa3e14d467146f44ee5322a937fd8c6fbf73
[2.0.0]: https://github.com/msabitov/effdnd/commit/eb94b5e4b14e91256c3ef73a5ab31922ebd67257
[1.0.3]: https://github.com/msabitov/effdnd/commit/0704b0527864fd374c0d6118908a73804c65d65a
[1.0.2]: https://github.com/msabitov/effdnd/commit/a419d42beeb2a509c7d07894f5f54d18e04f6688
[1.0.1]: https://github.com/msabitov/effdnd/commit/d988b232b2e8daca47a8b62511dcfe51248051d8
[1.0.0]: https://github.com/msabitov/effdnd/commit/d15da6313d421755c95e03e254b162dbc7269b0a