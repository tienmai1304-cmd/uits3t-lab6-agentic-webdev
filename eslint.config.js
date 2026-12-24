import js from '@eslint/js';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/** Patterns AI assistants keep re-introducing; see AI_FAILURE_AUDIT.md. */
const FORBIDDEN_IMPORTS = [
  { name: 'gridfs-stream', message: 'GridFS is retired. Use presigned R2/S3 uploads (apps/api/src/media).' },
  { name: 'multer-gridfs-storage', message: 'GridFS is retired. Use presigned R2/S3 uploads.' },
  { name: 'firebase', message: 'Firebase v8 namespaced SDK is retired. Import from firebase/app, firebase/auth.' },
];

export default tseslint.config(
  { ignores: ['**/dist/**', '**/node_modules/**', '**/coverage/**', 'playwright-report/**', 'test-results/**', '**/fixtures/**', 'apps/api/src/generated/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      'no-restricted-imports': ['error', { paths: FORBIDDEN_IMPORTS }],
      'no-restricted-syntax': [
        'error',
        { selector: "Literal[value=/https?:\\/\\/[a-z0-9-]+\\.herokuapp\\.com/]", message: 'Dead *.herokuapp.com endpoints are forbidden.' },
      ],
    },
  },
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': reactHooks, 'jsx-a11y': jsxA11y },
    rules: {
      ...reactHooks.configs.recommended.rules,
      ...jsxA11y.flatConfigs.recommended.rules,
      'no-console': 'error',
      // A horizontally scrolling region must be keyboard-focusable (WCAG 2.1.1).
      'jsx-a11y/no-noninteractive-tabindex': ['error', { roles: ['tabpanel', 'region'] }],
      'no-restricted-imports': [
        'error',
        {
          paths: [
            ...FORBIDDEN_IMPORTS,
            { name: 'form-data', message: "Node-only package. Use the browser's native FormData." },
            { name: 'react-dom', importNames: ['render', 'hydrate'], message: 'Removed in React 19. Use createRoot from react-dom/client.' },
          ],
        },
      ],
    },
  },
  {
    files: ['apps/api/**/*.ts', 'packages/**/*.ts', '*.config.{js,ts}', 'tests/**/*.ts'],
    languageOptions: { globals: globals.node },
  },
  {
    // Planted-defect strings in scanner tests are intentional.
    files: ['**/*.test.{ts,tsx}'],
    rules: { 'no-restricted-syntax': 'off' },
  },
);
