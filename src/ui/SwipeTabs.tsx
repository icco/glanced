import React, { createContext, useContext, useRef, useState } from 'react';
import type { GestureResponderEvent, ViewProps } from 'react-native';
import {
  Animated,
  StyleSheet,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';

const CLAIM_DISTANCE = 12;
const SWITCH_DISTANCE = 64;

interface Props {
  onPrevious?: () => void;
  onNext?: () => void;
  children: React.ReactNode;
}

const SwipeContext = createContext<ViewProps>({});

export function SwipeTabs({ onPrevious, onNext, children }: Props) {
  const { width } = useWindowDimensions();
  const [x] = useState(() => new Animated.Value(0));
  const start = useRef({ x: 0, y: 0 });

  const drag = (e: GestureResponderEvent) => {
    const dx = e.nativeEvent.pageX - start.current.x;
    return { dx, go: dx > 0 ? onPrevious : onNext };
  };
  const settle = () => {
    Animated.timing(x, {
      toValue: 0,
      duration: 200,
      useNativeDriver: true,
    }).start();
  };

  const handlers: ViewProps = {
    onStartShouldSetResponderCapture: e => {
      start.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
      return false;
    },
    // Not the capture phase, so a line that can move that way claims the drag first.
    onMoveShouldSetResponder: e => {
      const { dx, go } = drag(e);
      const dy = e.nativeEvent.pageY - start.current.y;
      return (
        !!go &&
        Math.abs(dx) > CLAIM_DISTANCE &&
        Math.abs(dx) > 2 * Math.abs(dy) &&
        !TextInput.State.currentlyFocusedInput()
      );
    },
    // Returning true stops the native ScrollView from taking over the drag.
    onResponderGrant: () => true,
    onResponderTerminationRequest: () => false,
    onResponderMove: e => {
      const { dx, go } = drag(e);
      x.setValue(go ? dx : 0);
    },
    onResponderRelease: e => {
      const { dx, go } = drag(e);
      if (go && Math.abs(dx) >= SWITCH_DISTANCE) {
        x.setValue(dx > 0 ? dx - width : dx + width);
        go();
      }
      settle();
    },
    onResponderTerminate: settle,
  };

  return (
    <SwipeContext.Provider value={handlers}>
      <View style={styles.clip}>
        <Animated.View
          style={[styles.fill, { transform: [{ translateX: x }] }]}
        >
          {children}
        </Animated.View>
      </View>
    </SwipeContext.Provider>
  );
}

export function SwipeArea({ children }: { children: React.ReactNode }) {
  const handlers = useContext(SwipeContext);
  return (
    <View testID="tab-swipe" style={styles.fill} {...handlers}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { flex: 1, overflow: 'hidden' },
  fill: { flex: 1 },
});
