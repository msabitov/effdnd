<p align="center">
  <a href="https://effnd.tech/dnd/">
    <img alt="EffDND: Declare nodes Draggable" src="https://effnd.tech/dnd/logo.svg" height="256px" />
  </a>
</p>

<h1 align="center">EffDND</h1>

<div align="center">

[![license](https://badgen.net/static/license/Apache%202.0/blue)](https://github.com/msabitov/effdnd/blob/master/LICENSE)
[![npm latest package](https://badgen.net/npm/v/effdnd)](https://www.npmjs.com/package/effdnd)
[![Coverage Status](https://coveralls.io/repos/github/msabitov/effdnd/badge.svg?branch=master)](https://coveralls.io/github/msabitov/effdnd?branch=master)
![minified size](https://badgen.net/bundlephobia/min/effdnd)
![minzipped size](https://badgen.net/bundlephobia/minzip/effdnd)
![install size](https://badgen.net/packagephobia/install/effdnd)

</div>

> **Declare nodes Draggable**
>
> Just like [HTMX](https://htmx.org/) lets you do AJAX with HTML attributes —  
> [EffDND](https://effnd.tech/dnd/) lets you do Drag & Drop with HTML attributes.
>
> **Zero configuration. Zero dependencies. ~5 KB gzipped (JS + CSS).**

---

## Links

-   [Docs](https://effnd.tech/dnd/)
-   [SourceCraft](https://sourcecraft.dev/msabitov/effdnd)
-   [GitHub](https://github.com/msabitov/effdnd)

## Quick start

**1. Install**

```sh
npm i effdnd
```

**2. Add attributes to your HTML**

```html
<ul data-dnd-scope="todo" data-dnd-reorder="y">
  <li data-dnd-item="1">
    Buy chocolate
    <span data-dnd-trigger></span>
  </li>
  <li data-dnd-item="2">
    Read a book
    <span data-dnd-trigger></span>
  </li>
</ul>
```

**3. Import once**

```ts
import 'effdnd';
import 'effdnd/style.css';
```

**That's it.** No `init()`, no factory, no wrapper.
Just import — and your HTML comes alive.
The CSS import is optional but brings sensible default styles for `trigger`, `item`, `scope` and `target` states.

## Features

- **Declarative** — behavior lives in HTML attributes, not JavaScript
- **Framework agnostic** — works with React, Vue, Svelte, Alpine, or no framework at all
- **SPA-ready** — `MutationObserver` picks up DOM added at runtime automatically
- **Reorder & transfer** — independent behaviors driven by their own attributes
- **Auto-scroll** during dragging (`data-dnd-scroll`)
- **Cascaded styling preserved** — the moving clone is inserted into the item's own parent, so inherited and parent-selector styles apply to it
- **Runtime theming** — style the active drag via `data-dnd-state` (`active`/`passive`) with your own CSS
- **Event system** — `onDrop`, `onReorder`, etc. with a typed `detail`
- **Tiny footprint** — ~5 KB gzipped (JS + CSS), zero dependencies
- **SSR & TypeScript** — full support

## License

Apache 2.0
