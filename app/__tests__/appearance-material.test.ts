import { themeForPreset } from '../src/theme';

describe('appearance and material axes', () => {
  it('keeps preset content while making only chrome glass', () => {
    const theme = themeForPreset('midnight', 'dark', 'glass');

    expect(theme.preset).toBe('midnight');
    expect(theme.material).toBe('glass');
    expect(theme.glass).toBe(true);
    expect(theme.canvas).toBe('#0B0D12');
    expect(theme.surface).toBe('#171B24');
    expect(theme.surfaceRaised).toMatch(/^rgba\(/);
    expect(theme.drawer).toMatch(/^rgba\(/);
  });

  it('allows Aurora to be explicitly solid', () => {
    const theme = themeForPreset('aurora', 'dark', 'solid');

    expect(theme.preset).toBe('aurora');
    expect(theme.material).toBe('solid');
    expect(theme.glass).toBe(false);
  });

  it('uses opaque chrome for the low-performance fallback', () => {
    const theme = themeForPreset('aurora', 'dark', 'glass', true);

    expect(theme.material).toBe('solid');
    expect(theme.glass).toBe(false);
    expect(theme.lowPerformance).toBe(true);
  });
});
