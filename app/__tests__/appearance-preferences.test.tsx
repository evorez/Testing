import React from 'react';
import { StyleSheet } from 'react-native';
import { Markdown } from '../src/components/Markdown';
import {
  lightTheme,
  withThemePreferences,
} from '../src/theme';
import { ThemeProvider, useTheme } from '../src/theme/ThemeProvider';
import { render } from '../test-utils/render';

function containsText(node: any, value: string): boolean {
  if (typeof node === 'string') return node.includes(value);
  if (!node || typeof node !== 'object') return false;
  if (Array.isArray(node)) {
    return node.some(child => containsText(child, value));
  }
  return containsText(node.children, value);
}

function findStyledText(node: any, value: string): any {
  if (!node || typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findStyledText(child, value);
      if (found) return found;
    }
    return null;
  }
  const style = StyleSheet.flatten(node.props?.style);
  if (style?.fontSize && containsText(node.children, value)) return node;
  return findStyledText(node.children, value);
}

describe('appearance preferences', () => {
  it('applies accent and bounded text scale to the theme', () => {
    const themed = withThemePreferences(
      lightTheme,
      'green',
      'extra-large',
    );
    expect(themed.accent).toBe('#067647');
    expect(themed.textScale).toBe(1.3);
    expect(themed.accentFill).toBe(themed.accent);
  });

  it('provides the selected palette through ThemeProvider', async () => {
    let theme: ReturnType<typeof useTheme> | undefined;
    function Probe() {
      theme = useTheme();
      return null;
    }
    await render(
      <ThemeProvider
        override="light"
        material="solid"
        accentColor="blue"
        fontScale="large"
      >
        <Probe />
      </ThemeProvider>,
    );
    expect(theme?.accent).toBe('#175CD3');
    expect(theme?.textScale).toBe(1.15);
  });

  it('scales actual Markdown reading text, not just a setting label', async () => {
    const { tree } = await render(
      <ThemeProvider
        override="light"
        material="solid"
        fontScale="extra-large"
      >
        <Markdown text="Readable answer" />
      </ThemeProvider>,
    );
    const text = findStyledText(tree.toJSON(), 'Readable answer');
    expect(text).toBeTruthy();
    const style = StyleSheet.flatten(text.props.style);
    expect(style.fontSize).toBe(19.5);
    expect(style.lineHeight).toBe(28.6);
  });
});
