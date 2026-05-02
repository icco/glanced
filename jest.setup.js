jest.mock('./specs/NativeGlancedTasks', () => ({
  getNativeGlancedTasks: () => ({
    getTasksJson: jest.fn(() => Promise.resolve('[]')),
    setTasksJson: jest.fn(() => Promise.resolve(true)),
  }),
}));
