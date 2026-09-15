import {getNativeGlancedTasks} from '../specs/NativeGlancedTasks';
import {loadTasks, saveTasks} from '../src/native/glancedTasks';

jest.mock('../specs/NativeGlancedTasks', () => {
  const native = {
    getTasksJson: jest.fn(),
    setTasksJson: jest.fn(),
  };
  return {getNativeGlancedTasks: () => native};
});

const native = jest.mocked(getNativeGlancedTasks()!);

beforeEach(() => jest.clearAllMocks());

test('loads native tasks and sends edited titles to native storage', async () => {
  native.getTasksJson.mockResolvedValue('[{"id":"one","title":"Original"}]');
  native.setTasksJson.mockResolvedValue(true);
  const tasks = await loadTasks();
  await saveTasks(tasks.map(task => ({...task, title: 'Edited'})));
  expect(native.setTasksJson).toHaveBeenCalledWith(
    '[{"id":"one","title":"Edited"}]',
  );
});

test('reports a negative native save acknowledgement as failure', async () => {
  native.setTasksJson.mockResolvedValue(false);
  await expect(saveTasks([])).rejects.toThrow('Could not save tasks');
});

test.each(['{}', 'null', 'invalid json'])(
  'rejects invalid stored data (%s) instead of allowing an empty queue overwrite',
  async json => {
    native.getTasksJson.mockResolvedValue(json);
    await expect(loadTasks()).rejects.toThrow();
  },
);
