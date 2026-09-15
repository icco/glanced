import React from 'react';
import {AppState, TextInput} from 'react-native';
import ReactTestRenderer, {act} from 'react-test-renderer';
import {TasksScreen} from '../src/screens/TasksScreen';
import {loadTasks, saveTasks, type Task} from '../src/native/glancedTasks';

jest.mock('../src/native/glancedTasks', () => ({
  loadTasks: jest.fn(),
  saveTasks: jest.fn(),
  newTaskId: () => 'new-task',
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({top: 0, bottom: 0, left: 0, right: 0}),
}));

const initialTasks: Task[] = [
  {id: 'first', title: 'First task'},
  {id: 'second', title: 'Second task'},
];
const mockLoad = jest.mocked(loadTasks);
const mockSave = jest.mocked(saveTasks);
let screen: ReactTestRenderer.ReactTestRenderer;

function button(label: string) {
  return screen.root.findAll(
    node => node.props.accessibilityLabel === label && !!node.props.onPress,
  )[0];
}

function input(label: string) {
  return screen.root.findAllByType(TextInput).find(
    node => node.props.accessibilityLabel === label,
  )!;
}

async function renderScreen() {
  await act(async () => {
    screen = ReactTestRenderer.create(<TasksScreen />);
  });
}

async function press(label: string) {
  await act(async () => {
    await button(label).props.onPress();
  });
}

async function type(label: string, value: string) {
  await act(async () => {
    input(label).props.onChangeText(value);
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockLoad.mockResolvedValue(initialTasks);
  mockSave.mockResolvedValue(undefined);
});

afterEach(async () => {
  await act(async () => screen?.unmount());
  jest.restoreAllMocks();
});

test('edits a title without changing task identity or queue order', async () => {
  await renderScreen();
  await press('Edit First task');
  await type('Task title', '  Updated title  ');
  await press('Save task');

  expect(mockSave).toHaveBeenCalledWith([
    {id: 'first', title: 'Updated title'},
    initialTasks[1],
  ]);
  expect(button('Edit Updated title')).toBeDefined();
  expect(button('Move Updated title up').props.disabled).toBe(true);
});

test('cancels edits and rejects blank titles without writing storage', async () => {
  await renderScreen();
  await press('Edit Second task');
  await type('Task title', '   ');
  expect(button('Save task').props.disabled).toBe(true);
  await act(async () => input('Task title').props.onSubmitEditing());
  await press('Cancel editing');

  expect(mockSave).not.toHaveBeenCalled();
  expect(button('Edit Second task')).toBeDefined();
});

test('keeps an edit and the stored queue on save failure, then allows retry', async () => {
  mockSave.mockRejectedValueOnce(new Error('Storage unavailable'));
  await renderScreen();
  await press('Edit First task');
  await type('Task title', 'Try again');
  await press('Save task');

  expect(input('Task title').props.value).toBe('Try again');
  expect(
    screen.root.findAllByProps({accessibilityRole: 'alert'})[0].props.children,
  ).toBe('Storage unavailable');
  expect(mockLoad).toHaveBeenCalledTimes(1);
  await press('Save task');
  expect(button('Edit Try again')).toBeDefined();
  expect(screen.root.findAllByProps({accessibilityRole: 'alert'})).toHaveLength(0);
});

test('retains a new task draft when saving fails', async () => {
  mockSave.mockRejectedValueOnce(new Error('Disk full'));
  await renderScreen();
  await type('New task', 'Another task');
  await press('Add task');
  expect(input('New task').props.value).toBe('Another task');
  expect(button('Edit Another task')).toBeUndefined();

  await press('Add task');
  expect(input('New task').props.value).toBe('');
  expect(mockSave).toHaveBeenLastCalledWith([
    ...initialTasks,
    {id: 'new-task', title: 'Another task'},
  ]);
});

test('guards duplicate submissions and shows changes only after saving', async () => {
  let finishSave!: () => void;
  mockSave.mockReturnValueOnce(
    new Promise(resolve => {
      finishSave = resolve;
    }),
  );
  await renderScreen();
  await type('New task', 'Another task');
  const submit = button('Add task').props.onPress;
  await act(async () => {
    submit();
    submit();
  });

  expect(mockSave).toHaveBeenCalledTimes(1);
  expect(button('Add task').props.disabled).toBe(true);
  expect(button('Remove First task').props.disabled).toBe(true);
  expect(button('Edit Another task')).toBeUndefined();

  await act(async () => finishSave());
  expect(button('Edit Another task')).toBeDefined();
});

test('requires a successful load before mutations and provides retry', async () => {
  mockLoad.mockRejectedValueOnce(new Error('Read failed'));
  await renderScreen();
  expect(input('New task').props.editable).toBe(false);
  expect(button('Add task').props.disabled).toBe(true);
  await press('Retry loading tasks');

  expect(input('New task').props.editable).toBe(true);
  expect(button('Edit First task')).toBeDefined();
  expect(mockSave).not.toHaveBeenCalled();
});

test('refreshes after an in-flight save when the app becomes active', async () => {
  const listener = jest.spyOn(AppState, 'addEventListener');
  let finishSave!: () => void;
  mockSave.mockReturnValueOnce(
    new Promise(resolve => {
      finishSave = resolve;
    }),
  );
  await renderScreen();
  await act(async () => {
    button('Remove Second task').props.onPress();
    listener.mock.calls[0][1]('active');
  });
  expect(mockLoad).toHaveBeenCalledTimes(1);

  mockLoad.mockResolvedValue([]);
  await act(async () => finishSave());
  expect(mockLoad).toHaveBeenCalledTimes(2);
  expect(button('Edit First task')).toBeUndefined();
});

test('closes an edit if the widget completed that task while away', async () => {
  const listener = jest.spyOn(AppState, 'addEventListener');
  await renderScreen();
  await press('Edit First task');
  await type('Task title', 'Unsaved title');
  mockLoad.mockResolvedValue([initialTasks[1]]);
  await act(async () => listener.mock.calls[0][1]('active'));

  expect(input('Task title')).toBeUndefined();
  expect(button('Edit Second task')).toBeDefined();
  expect(mockSave).not.toHaveBeenCalled();
});

test('repeats an in-flight read when activation could have changed the queue', async () => {
  const listener = jest.spyOn(AppState, 'addEventListener');
  let finishLoad!: (tasks: Task[]) => void;
  mockLoad.mockReturnValueOnce(
    new Promise(resolve => {
      finishLoad = resolve;
    }),
  );
  await renderScreen();
  await act(async () => listener.mock.calls[0][1]('active'));
  mockLoad.mockResolvedValue([initialTasks[1]]);
  await act(async () => finishLoad(initialTasks));

  expect(mockLoad).toHaveBeenCalledTimes(2);
  expect(button('Edit First task')).toBeUndefined();
  expect(button('Edit Second task')).toBeDefined();
});

test('reorders and removes tasks through confirmed saves', async () => {
  await renderScreen();
  await press('Move Second task up');
  expect(mockSave).toHaveBeenLastCalledWith([initialTasks[1], initialTasks[0]]);
  expect(button('Move Second task up').props.disabled).toBe(true);
  await press('Remove Second task');
  expect(mockSave).toHaveBeenLastCalledWith([initialTasks[0]]);
  expect(button('Edit Second task')).toBeUndefined();
});
