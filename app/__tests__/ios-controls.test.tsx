/**
 * The iOS controls.
 *
 * These are the parts a person touches, so the tests are about what
 * happens when they touch them: does the switch flip, does the slider
 * follow a finger, and is the number still a number afterwards.
 *
 * The old settings screen had a decorative bar with a minus and a plus
 * beside it. A test that only looked at the rendered tree would have
 * passed for that, because the bar looked like a slider. So these
 * tests drive the control itself.
 */

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { render, findByLabel, press, collectText } from '../test-utils/render';
import { IOSSwitch } from '../src/components/IOSSwitch';
import { IOSSlider } from '../src/components/IOSSlider';
import { IOSSegmented } from '../src/components/IOSSegmented';
import { SettingsScreen } from '../src/screens/SettingsScreen';
import { AppProvider } from '../src/store/AppContext';
import { ThemeProvider } from '../src/theme/ThemeProvider';

function wrap(element: React.ReactElement) {
  return (
    <ThemeProvider override="light" material="solid">
      {element}
    </ThemeProvider>
  );
}

/** The settings screen reads the app's settings, so it needs the store. */
function wrapWithStore(element: React.ReactElement) {
  return (
    <AppProvider>
      <ThemeProvider override="light" material="solid">
        {element}
      </ThemeProvider>
    </AppProvider>
  );
}

describe('the iOS switch', () => {
  it('reports itself as a switch and flips when pressed', async () => {
    let value = false;
    const onChange = (next: boolean) => {
      value = next;
    };

    const { tree, json } = await render(
      wrap(<IOSSwitch value={false} onValueChange={onChange} accessibilityLabel="Tool calling" />),
    );

    const node = findByLabel(tree.toJSON(), 'Tool calling');
    expect(node).not.toBeNull();
    expect(node!.props.accessibilityRole).toBe('switch');
    expect(node!.props.accessibilityState.checked).toBe(false);

    await press(node!);
    expect(value).toBe(true);
    expect(json).toBeTruthy();
  });

  it('is 51 by 31 points, the size iOS uses', async () => {
    const { tree } = await render(
      wrap(<IOSSwitch value onValueChange={() => {}} accessibilityLabel="x" />),
    );

    // The track is the switch's own shape, so the test looks for the
    // node that carries those dimensions rather than for a particular
    // place in the tree.
    const sizes: Array<{ width: number; height: number }> = [];

    (function walk(node: any) {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) {
        node.forEach(walk);
        return;
      }
      const style = Array.isArray(node.props?.style)
        ? Object.assign({}, ...node.props.style.filter(Boolean))
        : node.props?.style;
      if (style?.width && style?.height) {
        sizes.push({ width: style.width, height: style.height });
      }
      walk(node.children);
    })(tree.toJSON());

    expect(sizes).toEqual(
      expect.arrayContaining([{ width: 51, height: 31 }]),
    );
  });

  it('does not flip when it is disabled', async () => {
    let flipped = false;
    const { tree } = await render(
      wrap(
        <IOSSwitch
          value={false}
          disabled
          onValueChange={() => {
            flipped = true;
          }}
          accessibilityLabel="off"
        />,
      ),
    );

    const node = findByLabel(tree.toJSON(), 'off');
    await press(node!);
    expect(flipped).toBe(false);
  });

  it('animates a squash while the knob travels', async () => {
    const { tree } = await render(
      wrap(<IOSSwitch value={false} onValueChange={() => {}} accessibilityLabel="x" />),
    );
    const knob = tree.root.findByProps({ testID: 'ios-switch-knob' });
    const style = JSON.stringify(knob.props.style);
    expect(style).toContain('scaleX');
    expect(style).toContain('scaleY');
    expect(style).toContain('translateX');
  });
});

describe('the iOS slider', () => {
  it('is a draggable control, not a picture of one', async () => {
    let value = 0.5;
    const onChange = (next: number) => {
      value = next;
    };

    const { tree } = await render(
      wrap(
        <IOSSlider
          label="Temperature"
          value={0.5}
          min={0}
          max={2}
          step={0.05}
          onChange={onChange}
        />,
      ),
    );

    const node = findByLabel(tree.toJSON(), 'Temperature');
    expect(node).not.toBeNull();
    expect(node!.props.accessibilityRole).toBe('adjustable');
    expect(node!.props.accessibilityValue.min).toBe(0);
    expect(node!.props.accessibilityValue.max).toBe(2);

    // The gesture handlers are what make it a slider.
    expect(typeof node!.props.onResponderGrant).toBe('function');
    expect(typeof node!.props.onResponderMove).toBe('function');
    expect(node!.props.onStartShouldSetResponder()).toBe(true);
    expect(value).toBe(0.5);
  });

  it('moves the value when the track is pressed', async () => {
    const changes: number[] = [];

    const { tree } = await render(
      wrap(
        <IOSSlider
          label="Top-p"
          value={0}
          min={0}
          max={1}
          step={0.05}
          onChange={v => changes.push(v)}
        />,
      ),
    );

    const node = findByLabel(tree.toJSON(), 'Top-p');
    const grant = node!.props.onResponderGrant;

    // The slider has to know how wide it is before it can turn a touch
    // into a value, so the layout is delivered first.
    node!.props.onLayout({ nativeEvent: { layout: { width: 200, height: 44 } } });

    // The box is 200 wide with a 28-point knob, so the middle of it is
    // the middle of the range.
    grant({ nativeEvent: { locationX: 100 } });
    expect(changes.length).toBe(1);
    expect(changes[0]).toBeCloseTo(0.5, 5);
  });

  it('lands on the steps, not on whatever the finger was over', async () => {
    const changes: number[] = [];

    const { tree } = await render(
      wrap(
        <IOSSlider
          label="Temperature"
          value={0}
          min={0}
          max={2}
          step={0.05}
          onChange={v => changes.push(v)}
        />,
      ),
    );

    const node = findByLabel(tree.toJSON(), 'Temperature');
    const grant = node!.props.onResponderGrant;

    node!.props.onLayout({ nativeEvent: { layout: { width: 200, height: 44 } } });

    // 137 on a 200-point box is 123 of a 172-point travel — 0.715 of
    // the range, which is 1.43 and snaps to the next step, 1.45.
    grant({ nativeEvent: { locationX: 137 } });
    expect(changes[0]).toBeCloseTo(1.45, 5);
  });

  it('shows the value it holds', async () => {
    const { tree } = await render(
      wrap(
        <IOSSlider
          label="Max new tokens"
          value={512}
          min={32}
          max={2048}
          step={32}
          format={v => String(v)}
          onChange={() => {}}
        />,
      ),
    );

    expect(collectText(tree.toJSON()).join(' ')).toContain('512');
  });

  it('fills the track up to the middle of the knob', async () => {
    const { tree } = await render(
      wrap(
        <IOSSlider
          label="Temperature"
          value={1}
          min={0}
          max={2}
          step={0.05}
          onChange={() => {}}
        />,
      ),
    );

    const node = findByLabel(tree.toJSON(), 'Temperature');
    await ReactTestRenderer.act(async () => {
      node!.props.onLayout({
        nativeEvent: { layout: { width: 200, height: 44 } },
      });
    });

    // At half the range the knob's left edge is at 86, so the fill
    // reaches 86 - 14 = 72. Filling to the knob's *edge* instead would
    // make it 86 and poke out from under the knob.
    const widths: number[] = [];
    (function walk(current: any) {
      if (!current || typeof current !== 'object') return;
      if (Array.isArray(current)) {
        current.forEach(walk);
        return;
      }
      const style = Array.isArray(current.props?.style)
        ? Object.assign({}, ...current.props.style.filter(Boolean))
        : current.props?.style;
      if (typeof style?.width === 'number' && style?.height === '100%') {
        widths.push(style.width);
      }
      walk(current.children);
    })(tree.toJSON());

    expect(widths).toEqual([72]);
  });

  it('ignores a touch that lands before the slider knows its width', async () => {
    const changes: number[] = [];

    const { tree } = await render(
      wrap(
        <IOSSlider
          label="Temperature"
          value={0.5}
          min={0}
          max={2}
          step={0.05}
          onChange={v => changes.push(v)}
        />,
      ),
    );

    const node = findByLabel(tree.toJSON(), 'Temperature');
    node!.props.onResponderGrant({ nativeEvent: { locationX: 150 } });
    expect(changes).toEqual([]);
  });

  it('can be nudged by a screen reader', async () => {
    const changes: number[] = [];

    const { tree } = await render(
      wrap(
        <IOSSlider
          label="CPU threads"
          value={4}
          min={1}
          max={8}
          step={1}
          onChange={v => changes.push(v)}
        />,
      ),
    );

    const node = findByLabel(tree.toJSON(), 'CPU threads');
    expect(node!.props.accessibilityActions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: 'increment' }),
        expect.objectContaining({ name: 'decrement' }),
      ]),
    );

    node!.props.onAccessibilityAction({
      nativeEvent: { actionName: 'increment' },
    });
    expect(changes).toEqual([5]);

    node!.props.onAccessibilityAction({
      nativeEvent: { actionName: 'decrement' },
    });
    expect(changes).toEqual([5, 3]);
  });

  it('uses an animated glass bubble with release feedback', async () => {
    const { tree } = await render(
      wrap(
        <IOSSlider
          label="Temperature"
          value={0.5}
          min={0}
          max={2}
          step={0.05}
          onChange={() => {}}
        />,
      ),
    );
    const knob = tree.root.findByProps({ testID: 'ios-slider-knob' });
    expect(JSON.stringify(knob.props.style)).toContain('scale');
    expect(tree.root.findByProps({ testID: 'ios-slider-knob-highlight' })).toBeTruthy();
    const slider = findByLabel(tree.toJSON(), 'Temperature')!;
    expect(typeof slider.props.onResponderRelease).toBe('function');
    expect(typeof slider.props.onResponderTerminate).toBe('function');
  });
});

describe('the iOS segmented control', () => {
  it('shows the selected segment and changes on a press', async () => {
    let value = 'solid';

    const { tree } = await render(
      wrap(
        <IOSSegmented
          value={value}
          options={[
            { key: 'solid', label: 'Solid' },
            { key: 'glass', label: 'Glass' },
          ]}
          onChange={next => {
            value = next;
          }}
        />,
      ),
    );

    const solid = findByLabel(tree.toJSON(), 'Solid');
    expect(solid!.props.accessibilityState.selected).toBe(true);

    const glass = findByLabel(tree.toJSON(), 'Glass');
    expect(glass!.props.accessibilityState.selected).toBe(false);

    await press(glass!);
    expect(value).toBe('glass');
  });
});

describe('the settings screen', () => {
  it('has no minus and plus buttons', async () => {
    const { tree } = await render(
      wrapWithStore(<SettingsScreen />),
    );

    const text = collectText(tree.toJSON());
    expect(text).not.toContain('−');
    expect(text).not.toContain('–');
    // The only plus in the screen is the wording in a sentence, never a
    // button on its own.
    expect(text.filter(t => t.trim() === '+')).toHaveLength(0);
    expect(text.filter(t => t.trim() === '−')).toHaveLength(0);
  });

  it('has real sliders and real switches on their category screens', async () => {
    const { tree } = await render(
      wrapWithStore(
        <>
          <SettingsScreen category="generation" />
          <SettingsScreen category="performance" />
          <SettingsScreen category="agentMode" />
          <SettingsScreen category="cloud" />
          <SettingsScreen category="spending" />
        </>,
      ),
    );
    const json = tree.toJSON();

    const sliders: any[] = [];
    const switches: any[] = [];

    (function walk(node: any) {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) {
        node.forEach(walk);
        return;
      }
      if (node.props?.accessibilityRole === 'adjustable') sliders.push(node);
      if (node.props?.accessibilityRole === 'switch') switches.push(node);
      walk(node.children);
    })(json);

    // Temperature, top-p, max tokens, context, threads, GPU layers.
    expect(sliders.length).toBeGreaterThanOrEqual(6);
    // Tool calling, network tools, thinking, cloud models.
    expect(switches.length).toBeGreaterThanOrEqual(4);
  });
});
