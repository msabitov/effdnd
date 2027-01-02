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
![npm package minimized gzipped size](https://img.shields.io/bundlejs/size/effdnd)

</div>

> **Declare nodes Draggable**
>
> Just like [HTMX](https://htmx.org/) lets you do AJAX with HTML attributes —
> [EffDND](https://effnd.tech/dnd/) lets you do Drag & Drop with HTML attributes.
>
> **Zero configuration. Zero dependencies.**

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

**2. Import once**

```ts
import 'effdnd';
```

**3. Add attributes to your HTML**

```html
<ul data-dnd-scope="name:todo" data-dnd-target="action:reorder">
  <li data-dnd-item="name:1">
    Buy chocolate
    <span data-dnd-trigger></span>
  </li>
  <li data-dnd-item="name:2">
    Read a book
    <span data-dnd-trigger></span>
  </li>
</ul>
```

**That's it.** No `init()`, no factory, no wrapper — styles are injected by the library itself.
Nodes added at runtime are picked up automatically, so an SPA re-mount needs no re-init.

### Without a bundler (CDN)

```html
<script type="module" src="https://unpkg.com/effdnd/dist/global.js"></script>
<script type="module">
  effdnd.onDrop(event => console.log(event.detail.action));
</script>
```

The global build exposes the same API as the module entry under the `effdnd` name.
Any CDN that serves npm packages works the same way — jsDelivr, esm.sh, or a self-hosted copy.

## What you get

-   **Declarative** — behavior lives in HTML attributes, not JavaScript
-   **Framework agnostic** — React, Vue, Svelte, Alpine, or no framework at all
-   **Ready-to-use scenarios** — `append`, `prepend`, `remove`, `reorder`, `keep`
-   **Auto-scroll** during dragging (`data-dnd-scroll`)
-   **Runtime theming** — style the drag via `data-dnd-state` (`active`/`passive`)
-   **One typed event** — `effdnd` with a discriminated `detail.type`
-   **SSR & TypeScript** — full support

## Browser support

The baseline is set by the CSS `translate` property and `:where()` — see [caniuse](https://caniuse.com/mdn-css_properties_translate). Constructable stylesheets are used when available and fall back to a `<style>` element otherwise.

## License

Apache 2.0
