jest.mock('./specs/NativeGlanced', () => ({
  __esModule: true,
  default: {
    execute: jest.fn(() => Promise.resolve('[]')),
    begin: jest.fn(() => Promise.resolve()),
    commit: jest.fn(() => Promise.resolve()),
    rollback: jest.fn(() => Promise.resolve()),
    refreshWidgets: jest.fn(),
  },
}));

jest.mock('react-native-background-fetch', () => ({
  __esModule: true,
  default: {
    configure: jest.fn(() => Promise.resolve(2)),
    finish: jest.fn(),
    registerHeadlessTask: jest.fn(),
  },
}));

jest.mock('react-native-keychain', () => ({
  getGenericPassword: jest.fn(() => Promise.resolve(false)),
  setGenericPassword: jest.fn(() => Promise.resolve({})),
  resetGenericPassword: jest.fn(() => Promise.resolve(true)),
}));
