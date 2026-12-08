import js from '@eslint/js'
import globals from 'globals'
import react from 'eslint-plugin-react'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'

export default [
  { ignores: ['dist', '.claude', 'worker/.wrangler'] },

  // The AAC engine and speech layer are TypeScript. They hold the logic that can
  // silently produce a wrong pictogram, so they get real TS-aware linting rather
  // than the React config below, which only matches .js/.jsx.
  ...tseslint.configs.recommended.map((config) => ({
    ...config,
    files: ['src/**/*.ts'],
  })),
  {
    files: ['src/**/*.ts'],
    languageOptions: {
      globals: globals.browser,
    },
  },

  {
    files: ['**/*.{js,jsx}'],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
      parserOptions: {
        ecmaVersion: 'latest',
        ecmaFeatures: { jsx: true },
        sourceType: 'module',
      },
    },
    settings: { react: { version: '18.3' } },
    plugins: {
      react,
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...js.configs.recommended.rules,
      ...react.configs.recommended.rules,
      ...react.configs['jsx-runtime'].rules,
      ...reactHooks.configs.recommended.rules,
      'react/jsx-no-target-blank': 'off',
      // These are internal components in a single-app codebase, and the data
      // flowing through them originates in typed engine modules. Runtime
      // prop-types would duplicate that without catching anything new, and
      // would mean adding a dependency to express it.
      'react/prop-types': 'off',
      'react-refresh/only-export-components': [
        'warn',
        { allowConstantExport: true },
      ],
    },
  },

  // The Worker's tests run under Node.
  {
    files: ['worker/**/*.js'],
    languageOptions: { globals: { ...globals.node, ...globals.serviceworker } },
  },
]
