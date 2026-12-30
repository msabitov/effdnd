import typescript from '@rollup/plugin-typescript';
import terser from '@rollup/plugin-terser';
import cleaner from 'rollup-plugin-cleaner';
import json from './package.json' with { type: 'json' };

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
            index: 'src/index.ts',
            global: 'src/global.ts',
            constants: 'src/constants.ts',
            utils: 'src/utils.ts',
        },
        output: {
            dir: 'dist',
            banner,
            format: 'es',
            chunkFileNames: 'chunks/[name]-[hash].js',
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
            tsPlugin
        ]
    }
];
