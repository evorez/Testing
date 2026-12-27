/**
 * The Models tab's sort control.
 *
 * The request was for "Low RAM first" and "High RAM first" — the orders a
 * phone user actually cares about, because the first question with a local
 * model is "will this even fit on my phone".
 */
import React from 'react';
import { ModelsScreen } from '../src/screens/ModelsScreen';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import { AppProvider } from '../src/store/AppContext';
import {
  collectText,
  findPressableByText,
  isSelected,
  press,
  render,
} from '../test-utils/render';

function screen() {
  return (
    <AppProvider>
      <ThemeProvider>
        <ModelsScreen />
      </ThemeProvider>
    </AppProvider>
  );
}

describe('the Models tab', () => {
  it('does not reach the network while rendering', async () => {
    // The screen asks HuggingFace for real byte sizes on mount. If the
    // global fetch mock ever disappears, the suite starts making live
    // HTTPS requests and the run passes on one machine and fails on
    // another. This pins the guard in place.
    expect(jest.isMockFunction(global.fetch)).toBe(true);

    const { json } = await render(screen());

    expect(collectText(json).length).toBeGreaterThan(0);
  });

  it('offers the RAM orders the user asked for', async () => {
    const { json } = await render(screen());
    const texts = collectText(json);

    expect(texts).toContain('Low RAM first');
    expect(texts).toContain('High RAM first');
  });

  it('also offers name and downloaded-first orders', async () => {
    const { json } = await render(screen());
    const texts = collectText(json);

    expect(texts).toContain('Name A–Z');
    expect(texts).toContain('Downloaded first');
  });

  it('marks the current order as selected', async () => {
    const { json } = await render(screen());

    const lowRam = findPressableByText(json, 'Low RAM first');
    expect(lowRam).not.toBeNull();
    expect(isSelected(lowRam)).toBe(true);

    // The other orders are not selected.
    expect(isSelected(findPressableByText(json, 'High RAM first'))).toBe(false);
  });

  it('switches the order when a different chip is pressed', async () => {
    const { tree, json } = await render(screen());

    const highRam = findPressableByText(json, 'High RAM first');
    expect(highRam).not.toBeNull();

    await press(highRam);

    // The committed JSON of the *same* tree is re-read after the press.
    const after = tree.toJSON();
    expect(isSelected(findPressableByText(after, 'High RAM first'))).toBe(true);
    expect(isSelected(findPressableByText(after, 'Low RAM first'))).toBe(false);
  });
});
