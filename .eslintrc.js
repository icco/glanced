module.exports = {
  root: true,
  ignorePatterns: ['android/**/build/**', '.superpowers/**'],
  extends: '@react-native',
  overrides: [
    {
      files: ['jest.setup.js', 'jest.globalSetup.js'],
      env: {jest: true, node: true},
    },
  ],
};
