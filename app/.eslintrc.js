module.exports = {
  root: true,
  extends: '@react-native',
  overrides: [
    {
      // Jest config and setup files run under Node with the Jest globals
      // injected, not in a React Native module scope.
      files: ['jest.config.js', 'jest.setup.js', '**/__tests__/**'],
      env: {
        jest: true,
        node: true,
      },
    },
    {
      // Build and verification scripts run under plain Node.
      files: ['scripts/**/*.js'],
      env: {
        node: true,
      },
    },
    {
      // Binary container formats (GGUF) are read with bit twiddling. That's
      // the whole point of the module — the rule has nothing useful to say
      // about it.
      files: ['src/llama/gguf.ts'],
      rules: {
        'no-bitwise': 'off',
      },
    },
  ],
};
