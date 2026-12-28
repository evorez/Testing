/**
 * Browser stand-in for react-native-safe-area-context.
 *
 * The preview draws its own phone frame, so the insets are zero and the
 * SafeAreaView is a plain View.
 */
import React from 'react';
import { View } from 'react-native';

const insets = { top: 0, right: 0, bottom: 0, left: 0 };
const frame = { x: 0, y: 0, width: 390, height: 844 };

export const SafeAreaProvider = ({ children }: { children: React.ReactNode }) => (
  <View style={{ flex: 1 }}>{children}</View>
);

export const SafeAreaView = ({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: any;
}) => <View style={style}>{children}</View>;

export const SafeAreaInsetsContext = React.createContext(insets);
export const useSafeAreaInsets = () => insets;
export const useSafeAreaFrame = () => frame;
export const initialWindowMetrics = { insets, frame };
