import { defineConfig, globalIgnores } from 'eslint/config'
import nextPlugin from '@next/eslint-plugin-next'
import reactHooks from 'eslint-plugin-react-hooks'
import tsParser from '@typescript-eslint/parser'

// eslint-config-next/core-web-vitals bundles eslint-plugin-react, which is not
// yet compatible with ESLint 10 (`contextOrFilename.getFilename is not a
// function`). This flat config wires the rules that DO work on the installed
// toolchain — Next core rules and React Hooks rules — with a TypeScript-aware
// parser. Revert to `core-web-vitals` once the plugin catches up.
const eslintConfig = defineConfig([
  globalIgnores(['.next/**/*', '.next', 'out/**/*', 'out', 'build/**/*', 'build', 'next-env.d.ts']),
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        ecmaFeatures: { jsx: true },
      },
    },
    plugins: {
      '@next/next': nextPlugin,
      'react-hooks': reactHooks,
    },
    rules: {
      ...nextPlugin.configs.recommended.rules,
      ...reactHooks.configs.recommended.rules,
    },
  },
])

export default eslintConfig
