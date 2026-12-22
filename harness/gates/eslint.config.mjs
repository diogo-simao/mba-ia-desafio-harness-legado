import js from '@eslint/js'
import tseslint from 'typescript-eslint'
import balcao from './eslint-plugin-balcao.mjs'

const CODIGO = '**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}'

export default [
  { ignores: ['**/node_modules/**', '**/dist/**'] },
  // Comentário no código não muda regra nenhuma: `eslint-disable` é ignorado e ainda vira aviso.
  { linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: 'error' } },
  { files: [CODIGO], ...js.configs.recommended },
  ...tseslint.configs.recommended.map((config) => ({ ...config, files: config.files ?? [CODIGO] })),
  {
    files: [CODIGO],
    rules: {
      'no-undef': 'off', // o tsc já confere, inclusive nos .js
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        // Só parâmetro pode ficar sem uso, e com `_` na frente: o Express exige quatro no tratador de erro.
        { args: 'after-used', argsIgnorePattern: '^_', caughtErrors: 'all', ignoreRestSiblings: false },
      ],
    },
  },
  {
    files: [`api/src/${CODIGO}`],
    ignores: ['api/src/config/**'],
    plugins: { balcao },
    rules: { 'balcao/g5-env-na-api': 'error' },
  },
  {
    files: [`web/src/${CODIGO}`],
    ignores: ['web/src/config/**'],
    plugins: { balcao },
    rules: { 'balcao/g5-env-no-front': 'error' },
  },
  {
    files: [`api/src/${CODIGO}`, `web/src/${CODIGO}`],
    plugins: { balcao },
    rules: { 'balcao/g11-endereco-fixo': 'error' },
  },
  {
    files: ['api/src/**/*.test.*', 'web/src/**/*.test.*'],
    plugins: { balcao },
    rules: { 'balcao/g10-teste-sem-export': 'error' },
  },
]
