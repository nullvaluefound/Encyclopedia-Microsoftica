import eslint from '@eslint/js';

export default [
  {
    ignores: ['dist/**', 'coverage/**', 'node_modules/**', 'playwright-report/**', 'test-results/**', '_bmad/**', '**/*.ts', '**/*.tsx'],
  },
  eslint.configs.recommended,
];
