import 'react-native-get-random-values';
import { AppRegistry } from 'react-native';
import BackgroundFetch from 'react-native-background-fetch';
import App from './App';
import { name as appName } from './app.json';
import { headlessSync } from './src/sync/scheduler';

AppRegistry.registerComponent(appName, () => App);
BackgroundFetch.registerHeadlessTask(headlessSync);
