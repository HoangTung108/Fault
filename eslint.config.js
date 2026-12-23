import ts from 'typescript-eslint'
const boundary = (files, patterns) => ({
  files,
  rules: {
    'no-restricted-imports': [
      'error',
      { patterns: ['phaser', '**/starter/**', '**/api', '**/app', ...patterns] },
    ],
    'no-restricted-globals': ['error', 'document', 'window', 'localStorage', 'navigator'],
  },
})
export default [
  ...ts.configs.recommended,
  boundary(['src/engine/**/*.ts'], ['**/modules/**', '**/platform/**']),
  boundary(['src/modules/**/*.ts'], ['**/platform/**']),
  {
    files: ['src/platform/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: ['**/starter/**', '**/modules/**', '**/api', '**/app'] },
      ],
    },
  },
]
