/** @type {import('ts-jest').JestConfigWithTsJest} */
const tsJestTransformer = require.resolve('ts-jest');

module.exports = {
  transform: {
    '^.+\\.tsx?$': [tsJestTransformer, { tsconfig: 'tsconfig.spec.json' }],
  },
  testEnvironment: 'node',
  testMatch: ['**/tests/**/*.test.ts'], 
  moduleFileExtensions: ['ts', 'js', 'json', 'node'],
  verbose: true,
  forceExit: true,
  clearMocks: true,
};