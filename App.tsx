import React from 'react';
import {StatusBar, Text, useColorScheme} from 'react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';

function App() {
  const isDarkMode = useColorScheme() === 'dark';

  return (
    <SafeAreaProvider>
      <StatusBar barStyle={isDarkMode ? 'light-content' : 'dark-content'} />
      <Text>Glanced</Text>
    </SafeAreaProvider>
  );
}

export default App;
