/**
 * The composer, and the Android keyboard.
 *
 * The report was that the chat input was behind the keyboard while
 * typing. The cause is not a missing margin: the app draws edge to edge
 * (`edgeToEdgeEnabled=true`, target SDK 36), and in edge-to-edge mode
 * Android no longer resizes the window for the keyboard. `adjustResize`
 * is ignored and the IME arrives as an inset instead, so React Native
 * has to be told to pad.
 *
 * Two things have to hold:
 *
 *   1. The composer pads on Android, not only on iOS.
 *   2. The padding is the right size. The keyboard's `screenY` is
 *      measured from the top of the screen, but the composer sits below
 *      the status bar, so the two have to be put in the same coordinate
 *      space — which is what `keyboardVerticalOffset` is for.
 *
 * The second one is easy to get wrong by a status bar's height, which
 * is exactly the kind of bug that only shows up on a real phone.
 */
import React from 'react';
import { ChatScreen } from '../src/screens/ChatScreen';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import { AppProvider } from '../src/store/AppContext';
import { render } from '../test-utils/render';

// A phone with a notch: the top inset is not zero.
jest.mock('react-native-safe-area-context', () => {
  const React = require('react');
  const insets = { top: 44, right: 0, bottom: 34, left: 0 };
  const frame = { x: 0, y: 0, width: 390, height: 844 };
  return {
    SafeAreaProvider: ({ children }: { children?: unknown }) => children,
    SafeAreaView: ({ children }: { children?: unknown }) =>
      React.createElement('SafeAreaView', null, children),
    SafeAreaInsetsContext: React.createContext(insets),
    useSafeAreaInsets: () => insets,
    useSafeAreaFrame: () => frame,
    initialWindowMetrics: { insets, frame },
  };
});

/**
 * The props the composer was given.
 *
 * `KeyboardAvoidingView` does not forward `behavior` or
 * `keyboardVerticalOffset` to the view it renders, so the props have to
 * be caught where they are passed in. The module is replaced with a
 * stand-in that records them and renders its children, which is all the
 * real one does as far as the layout is concerned.
 */
const captured: Array<Record<string, unknown>> = [];

jest.mock(
  'react-native/Libraries/Components/Keyboard/KeyboardAvoidingView',
  () => {
    const React = require('react');
    const { View } = require('react-native');
    return {
      __esModule: true,
      default: (props: Record<string, unknown>) => {
        captured.push(props);
        return React.createElement(View, null, props.children);
      },
    };
  },
);

function lastAvoidingProps(): Record<string, unknown> | undefined {
  return captured[captured.length - 1];
}

describe('the composer and the keyboard', () => {
  it('pads for the keyboard', async () => {
    await render(
      <AppProvider>
        <ThemeProvider override="light">
          <ChatScreen />
        </ThemeProvider>
      </AppProvider>,
    );

    const props = lastAvoidingProps();
    expect(props).toBeDefined();
    // `padding`, not `height` and not `position`: the composer keeps its
    // size and the thread above it shrinks.
    expect(props?.behavior).toBe('padding');
  });

  it('puts the keyboard inset in the same coordinate space as the composer', async () => {
    await render(
      <AppProvider>
        <ThemeProvider override="light">
          <ChatScreen />
        </ThemeProvider>
      </AppProvider>,
    );

    // The screen's SafeAreaView pads the top by the status bar, so the
    // composer lives 44pt below the top of the screen. The keyboard's
    // screenY is not, so the offset has to make up the difference —
    // without it the composer sits a status bar's height too low.
    expect(lastAvoidingProps()?.keyboardVerticalOffset).toBe(44);
  });
});
