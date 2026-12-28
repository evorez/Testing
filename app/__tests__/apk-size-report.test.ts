import {
  parseListing,
  groupAreas,
  buildReport,
  formatSize,
} from '../scripts/apk-size-report';

/**
 * The real listing of a release APK, reduced to the shape that matters:
 * the summary line, a couple of native libraries and the Hexagon assets.
 */
const LISTING = [
  '  Length      Date    Time    Name',
  '---------  ---------- -----   ----',
  ' 16777216  12-27-26 16:16   lib/arm64-v8a/librnllama.so',
  ' 14680064  12-27-26 16:16   lib/arm64-v8a/librnllama_v8_2_dotprod_i8mm.so',
  '   850000  12-27-26 16:16   lib/arm64-v8a/librnllama_jni.so',
  '  7130316  12-27-26 16:16   lib/arm64-v8a/libreactnative.so',
  '  2050120  12-27-26 16:16   assets/ggml-hexagon/libggml-htp-v73.so',
  '  1290000  12-27-26 16:16   assets/index.android.bundle',
  '  9753492  12-27-26 16:16   classes.dex',
  '    12345  12-27-26 16:16   res/values/strings.xml',
  ' 116957875  12-27-26 16:16   246 files',
].join('\n');

describe('APK size report', () => {
  it('reads the file list out of an unzip listing', () => {
    const entries = parseListing(LISTING);
    expect(entries).toHaveLength(8);
    expect(entries[0]).toEqual({
      name: 'lib/arm64-v8a/librnllama.so',
      size: 16777216,
    });
  });

  it('ignores the summary line, which has no file name', () => {
    const entries = parseListing(LISTING);
    expect(entries.some(e => e.name.includes('files'))).toBe(false);
    expect(entries.every(e => e.name.length > 0)).toBe(true);
  });

  it('sorts the entries from largest to smallest', () => {
    const sizes = parseListing(LISTING).map(e => e.size);
    expect([...sizes].sort((a, b) => b - a)).toEqual(sizes);
  });

  it('tells the llama.cpp engine apart from the JNI wrapper', () => {
    const areas = groupAreas(parseListing(LISTING));
    const engine = areas.find(a => a.label === 'llama.cpp engine');
    const jni = areas.find(a => a.label === 'llama.rn JNI wrappers');

    expect(engine?.size).toBe(16777216 + 14680064);
    expect(jni?.size).toBe(850000);
  });

  it('counts the Hexagon libraries separately, because a CPU build cannot use them', () => {
    const areas = groupAreas(parseListing(LISTING));
    const hexagon = areas.find(a => a.label === 'Hexagon DSP libraries');
    expect(hexagon?.size).toBe(2050120);
    expect(hexagon?.note).toMatch(/unused/i);
  });

  it('accounts for every byte of the listed content', () => {
    const entries = parseListing(LISTING);
    const total = entries.reduce((sum, e) => sum + e.size, 0);
    const areas = groupAreas(entries);
    expect(areas.reduce((sum, a) => sum + a.size, 0)).toBe(total);
  });

  it('writes a report that names the download size and every area', () => {
    const report = buildReport(parseListing(LISTING), 109058723);
    expect(report).toMatch(/Download size: 104\.0 MiB/);
    expect(report).toMatch(/llama\.cpp engine/);
    expect(report).toMatch(/React Native runtime/);
    expect(report).toMatch(/JavaScript bundle/);
    expect(report).toContain('librnllama.so');
  });

  it('formats sizes in the unit that fits', () => {
    expect(formatSize(1024 * 1024 * 3.5)).toBe('3.5 MiB');
    expect(formatSize(2048)).toBe('2 KiB');
    expect(formatSize(512)).toBe('512 B');
  });
});
