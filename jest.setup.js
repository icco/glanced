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
