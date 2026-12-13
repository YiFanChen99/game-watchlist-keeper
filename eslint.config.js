import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

// Shared by every package. ESLint uses the config nearest to each linted file,
// so a package only needs its own eslint.config.js to diverge from this one.
export default defineConfig([
    globalIgnores(['**/dist/', '**/dist-dev/', 'packages/apps-script/original/', '_site/']),

    {
        files: ['**/*.{js,mjs}'],
        extends: [js.configs.recommended],
        languageOptions: {
            globals: globals.node,
        },
    },

    {
        files: ['**/*.ts'],
        extends: [
            js.configs.recommended,
            tseslint.configs.recommendedTypeChecked,
            tseslint.configs.stylisticTypeChecked,
        ],
        languageOptions: {
            parserOptions: {
                projectService: true,
                tsconfigRootDir: import.meta.dirname,
            },
        },
        rules: {
            '@typescript-eslint/no-unused-vars': [
                'error',
                { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
            ],
        },
    },

    // userscript-steamgifts: its features (annotate/, filter/) depend only on page/, never on each other;
    // page/ depends on no feature. main.ts wires them together.
    ...[
        ['annotate', ['filter']],
        ['filter', ['annotate']],
        ['page', ['annotate', 'filter']],
    ].map(([folder, forbidden]) => ({
        files: [`packages/userscript-steamgifts/src/${folder}/**/*.ts`],
        rules: {
            'no-restricted-imports': ['error', {
                patterns: [{
                    group: forbidden.map(name => `../${name}/*`),
                    message: 'annotate/ and filter/ share only page/; let main.ts connect them.',
                }],
            }],
        },
    })),
]);
