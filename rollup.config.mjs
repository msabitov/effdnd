import typescript from '@rollup/plugin-typescript';
import terser from '@rollup/plugin-terser';
import cleaner from 'rollup-plugin-cleaner';
import json from './package.json' with { type: 'json' };
import { copyFileSync } from 'fs';

const banner = `/*
* EffDND v${json.version}
* {@link ${json.repository.url}}
* Copyright (c) Marat Sabitov
* @license ${json.license}
*/`;

const tsPlugin = typescript({
    tsconfig: 'tsconfig.json'
});

export default [
    {
        input: {
            index: 'index.ts',
        },
        output: {
            dir: 'dist',
            banner,
            format: 'es',
            plugins: [
                terser(),
            ]
        },
        plugins: [
            cleaner({
                targets: [
                  './dist/'
                ]
            }),
            tsPlugin,
            {
                name: 'copy-css',
                writeBundle() {
                    copyFileSync('index.css', 'dist/index.css');
                    // Ship type declarations for the documented CSS import.
                    // Resolves `import 'effdnd/style.css'` in TypeScript apps
                    // (the module name must match the "style.css" export).
                    copyFileSync('css.d.ts', 'dist/style.css.d.ts');
                }
            }
        ]
    }
];
