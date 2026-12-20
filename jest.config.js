module.exports = {
  preset: '@react-native/jest-preset',
  globalSetup: '<rootDir>/jest.globalSetup.js',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  testTimeout: 30000,
  testPathIgnorePatterns: ['/node_modules/', '/__tests__/helpers/', '/__tests__/ui/helpers', '/android/'],
};
