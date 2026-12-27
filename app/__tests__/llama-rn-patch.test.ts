/**
 * Guards for the llama.rn patch.
 *
 * The patch is the one piece of this repository that can silently break the
 * Android build: patch-package applies it after npm installs llama.rn, and a
 * patch that no longer matches the published sources fails the native
 * compile with errors that look nothing like a patch problem.
 *
 * These tests pin down the three things that went wrong before:
 *
 *   1. the patch must still match the installed llama.rn exactly,
 *   2. it must apply to a pristine upstream copy — not just to the copy in
 *      node_modules, which the previous patch run already modified, and
 *   3. it must stay small. The first version carried ~1 kB of hunks for
 *      llama.rn APIs that no longer exist, which is what broke the build.
 */

// The app's tsconfig only pulls in the Jest types on purpose, so that
// application code cannot accidentally reach for a Node API. This test runs
// in Node, so it asks for those types explicitly.
/// <reference types="node" />

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const appRoot = path.resolve(__dirname, '..');
const patchPath = path.join(appRoot, 'patches', 'llama.rn+0.13.1.patch');
const llamaRoot = path.join(appRoot, 'node_modules', 'llama.rn');

const patchText = fs.readFileSync(patchPath, 'utf8');

/** The files the patch is allowed to touch. */
const PATCHED_FILES = [
  'node_modules/llama.rn/android/src/main/java/com/rnllama/RNLlama.java',
  'node_modules/llama.rn/cpp/jsi/JSIParams.cpp',
];

function touchedFiles(): string[] {
  return patchText
    .split('\n')
    .filter(line => line.startsWith('diff --git '))
    .map(line => {
      const match = line.match(/^diff --git a\/(.+?) b\/(.+)$/);
      if (!match) {
        throw new Error(`Unparseable diff header: ${line}`);
      }
      return match[2];
    });
}

function runPatch(cwd: string, extraArgs: string[]): { status: number | null; output: string } {
  const result = spawnSync('patch', ['-p1', ...extraArgs], {
    cwd,
    input: patchText,
    encoding: 'utf8',
  });

  return { status: result.status, output: `${result.stdout ?? ''}${result.stderr ?? ''}` };
}

describe('the llama.rn patch', () => {
  it('is installed against the version of llama.rn the app depends on', () => {
    const packageJson = JSON.parse(
      fs.readFileSync(path.join(llamaRoot, 'package.json'), 'utf8'),
    );

    expect(packageJson.version).toBe('0.13.1');
    expect(path.basename(patchPath)).toBe(`llama.rn+${packageJson.version}.patch`);
  });

  it('only touches the two files the fixes live in', () => {
    expect(touchedFiles()).toEqual(PATCHED_FILES);
  });

  it('stays small enough to review', () => {
    // The broken version was ~47 KB. Anything above 8 KB means hunks for
    // APIs that no longer exist crept back in.
    expect(patchText.length).toBeLessThan(8 * 1024);
  });

  it('is applied to the installed llama.rn', () => {
    // Reversing the patch against the installed sources only succeeds when
    // every hunk is present, which is what patch-package did.
    const result = runPatch(appRoot, ['--dry-run', '-R', '--forward']);

    expect(result.output).not.toMatch(/FAILED|hunk #\d+ FAILED/);
    expect(result.status).toBe(0);
  });

  it('applies to a pristine copy of the upstream sources', () => {
    // Round trip: undo the patch to get the upstream sources back, then
    // apply it again and check that the result is identical to what is
    // installed. That proves the patch still applies to a fresh install.
    const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'phoneai-patch-'));

    try {
      for (const file of PATCHED_FILES) {
        const source = path.join(appRoot, file);
        const destination = path.join(workDir, file);

        fs.mkdirSync(path.dirname(destination), { recursive: true });
        fs.copyFileSync(source, destination);
      }

      const undo = runPatch(workDir, ['-R', '--forward']);
      expect(undo.output).not.toMatch(/FAILED|hunk #\d+ FAILED/);
      expect(undo.status).toBe(0);

      const redo = runPatch(workDir, ['--forward']);
      expect(redo.output).not.toMatch(/FAILED|hunk #\d+ FAILED/);
      expect(redo.status).toBe(0);

      for (const file of PATCHED_FILES) {
        expect(fs.readFileSync(path.join(workDir, file), 'utf8')).toBe(
          fs.readFileSync(path.join(appRoot, file), 'utf8'),
        );
      }
    } finally {
      fs.rmSync(workDir, { recursive: true, force: true });
    }
  });

  it('keeps the Qualcomm SoC fix', () => {
    const java = fs.readFileSync(
      path.join(llamaRoot, 'android/src/main/java/com/rnllama/RNLlama.java'),
      'utf8',
    );

    // SM8750A and friends carry a trailing letter; without the optional
    // suffix the word boundary never matches and the device is not detected.
    expect(java).toContain('SM8450|SM8550|SM8635|SM8650|SM8750|SM8845|SM8850)[A-Z]?');
    expect(java).toContain('\\\\bSM8\\\\d{3}[A-Z]?\\\\b');
  });

  it('keeps the thinking end tag fix', () => {
    const params = fs.readFileSync(path.join(llamaRoot, 'cpp/jsi/JSIParams.cpp'), 'utf8');

    // Tokenizers that merge the newline into the preceding token deliver the
    // end tag on its own, so the trimmed variant has to be tokenized too.
    expect(params).toContain('trimmedEndTagStart');
    expect(params).toContain('thinkingEndTag.substr(trimmedEndTagStart)');
  });
});
