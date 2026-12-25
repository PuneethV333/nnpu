// @ts-check
import { fileURLToPath } from 'node:url';
import eslint from '@eslint/js';
import eslintPluginPrettierRecommended from 'eslint-plugin-prettier/recommended';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    // `src/generated/**` is the real output path (prisma/schema.prisma sets
    // `output = "../src/generated/prisma"`), so `generated/**` never matched it
    // and lint crawls ~1000 generated files plus a binary wasm on every run.
    ignores: [
      'dummy.js',
      'dist/**',
      'generated/**',
      'src/generated/**',
      // The seed script sits outside tsconfig's `src` rootDir (adding it there
      // would shift the build entrypoint), so the type-aware project service
      // cannot parse it.
      'prisma/**',
    ],
  },
  eslint.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  eslintPluginPrettierRecommended,
  {
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.jest,
      },
      sourceType: 'commonjs',
      parserOptions: {
        projectService: true,
        allowDefaultProject: true,
        tsconfigRootDir: fileURLToPath(new URL('.', import.meta.url)),
      },
    },
  },
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-floating-promises': 'warn',
      '@typescript-eslint/no-unsafe-argument': 'warn',
      'prettier/prettier': ['error', { endOfLine: 'auto' }],
    },
  },
);
