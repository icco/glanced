import React, { useRef, useState } from 'react';
import type { GestureResponderEvent } from 'react-native';
import { Animated, StyleSheet, Text, View } from 'react-native';
import type { Kind, Neighbors } from '../cards/model';
import { kindLabels } from './LineMenu';
import type { Palette } from './theme';
import { useStyles } from './theme';

const CLAIM_DISTANCE = 12;
const MOVE_DISTANCE = 96;

interface Props {
  lineId: string;
  targets: Neighbors;
  color: string;
  onMove: (kind: Kind) => Promise<void>;
  children: React.ReactNode;
}

export function SwipeToMove({
  lineId,
  targets,
  color,
  onMove,
  children,
}: Props) {
  const styles = useStyles(makeStyles);
  const [x] = useState(() => new Animated.Value(0));
  const start = useRef({ x: 0, y: 0 });
  const [side, setSide] = useState<keyof Neighbors | null>(null);
  const [armed, setArmed] = useState(false);

  const offset = (e: GestureResponderEvent) => {
    const dx = e.nativeEvent.pageX - start.current.x;
    const toward: keyof Neighbors = dx > 0 ? 'right' : 'left';
    return { dx, toward, target: targets[toward] };
  };
  const reset = () => {
    setArmed(false);
    Animated.spring(x, { toValue: 0, useNativeDriver: true }).start(
      ({ finished }) => {
        if (finished) {
          setSide(null);
        }
      },
    );
  };
  const target = side && targets[side];

  return (
    <View
      testID={`swipe-${lineId}`}
      onStartShouldSetResponderCapture={e => {
        start.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
        return false;
      }}
      onMoveShouldSetResponderCapture={e => {
        const { dx, target: to } = offset(e);
        const dy = e.nativeEvent.pageY - start.current.y;
        return (
          !!to &&
          Math.abs(dx) > CLAIM_DISTANCE &&
          Math.abs(dx) > 2 * Math.abs(dy)
        );
      }}
      // Returning true stops the native ScrollView from taking over the drag.
      onResponderGrant={() => true}
      onResponderTerminationRequest={() => false}
      onResponderMove={e => {
        const { dx, toward, target: to } = offset(e);
        x.setValue(to ? dx : 0);
        setSide(to ? toward : null);
        setArmed(!!to && Math.abs(dx) >= MOVE_DISTANCE);
      }}
      onResponderRelease={e => {
        const { dx, target: to } = offset(e);
        if (to && Math.abs(dx) >= MOVE_DISTANCE) {
          onMove(to).catch(reset);
        } else {
          reset();
        }
      }}
      onResponderTerminate={reset}
    >
      {target ? (
        <View
          style={[styles.under, side === 'left' && styles.underLeft]}
          pointerEvents="none"
        >
          <Text style={[styles.label, armed && styles.armed]}>
            {side === 'right'
              ? `${kindLabels[target]} →`
              : `← ${kindLabels[target]}`}
          </Text>
        </View>
      ) : null}
      <Animated.View
        style={{ backgroundColor: color, transform: [{ translateX: x }] }}
      >
        {children}
      </Animated.View>
    </View>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    under: {
      ...StyleSheet.absoluteFill,
      justifyContent: 'center',
      alignItems: 'flex-start',
    },
    underLeft: { alignItems: 'flex-end' },
    label: { fontSize: 14, color: c.muted },
    armed: { color: c.ink, fontWeight: '700' },
  });
