const {NativeModules} = require('react-native');

NativeModules.GlancedTasks = {
  getTasksJson: jest.fn(() => Promise.resolve('[]')),
  setTasksJson: jest.fn(() => Promise.resolve(true)),
};
