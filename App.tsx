import React from 'react';
import {StatusBar} from 'react-native';
import {GestureHandlerRootView} from 'react-native-gesture-handler';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import AppNavigator from './src/navigation/AppNavigator';
import {Colors} from './src/theme/colors';
import {DebugOverlay} from './src/components/common/DebugOverlay';

export default function App() {
  return (
    <GestureHandlerRootView style={{flex: 1}}>
      <SafeAreaProvider>
        {/* translucent=false keeps the status bar opaque with the correct color */}
        <StatusBar
          translucent={false}
          barStyle="dark-content"
          backgroundColor={Colors.background}
        />
        <AppNavigator />
        {/* Debug overlay — dev builds only. Remove or gate on a settings flag for release. */}
        {__DEV__ && <DebugOverlay />}
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
