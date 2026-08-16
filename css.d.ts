/**
 * CSS side-effect imports for TypeScript.
 *
 * - `declare module '*.css'` lets local/relative .css imports (e.g.
 *   `import './index.css'` in tests or apps) compile without error.
 * - The explicit `'effdnd/style.css'` module matches the package's
 *   `"./style.css"` export, so the documented `import 'effdnd/style.css'`
 *   resolves under `moduleResolution: bundler`.
 *
 * This file is copied into the published bundle as `style.css.d.ts`.
 */
declare module '*.css' {
    const content: undefined;
    export default content;
}

declare module 'effdnd/style.css';