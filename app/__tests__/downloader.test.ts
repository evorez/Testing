/**
 * The models directory and the download path.
 *
 * The failure this guards against is real: on a device the download died with
 *
 *   ENOENT: /data/user/0/<pkg>/files/models/<model>.gguf.part:
 *   open failed: ENOENT (No such file or directory)
 *
 * because the native downloader opens the target file directly and the
 * models directory was not there.
 */

import * as fs from '../src/llama/fs';
import {
  MODELS_DIR,
  downloadModel,
  ensureModelsDir,
  localPathFor,
} from '../src/llama/downloader';

const RNFS = require('@dr.pogodin/react-native-fs');

/** A tiny in-memory filesystem so the mocks behave like the real module. */
let directories = new Set<string>();

function useFakeFilesystem() {
  directories = new Set<string>();
  RNFS.exists.mockImplementation(async (p: string) => directories.has(p));
  RNFS.stat.mockImplementation(async (p: string) => {
    if (!directories.has(p)) throw new Error('ENOENT');
    return { size: 0, isDirectory: () => true, isFile: () => false };
  });
  RNFS.mkdir.mockImplementation(async (p: string) => {
    directories.add(p);
  });
}

describe('models directory', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useFakeFilesystem();
  });

  it('creates the directory when it is missing', async () => {
    await ensureModelsDir();
    expect(RNFS.mkdir).toHaveBeenCalledWith(MODELS_DIR);
    expect(directories.has(MODELS_DIR)).toBe(true);
  });

  it('does not create it again when it is already there', async () => {
    directories.add(MODELS_DIR);
    await ensureModelsDir();
    expect(RNFS.mkdir).not.toHaveBeenCalled();
  });

  it('says so when the directory cannot be created', async () => {
    // mkdir "succeeds" but nothing is there — the check after it is what
    // catches that, and the user gets a message instead of an ENOENT later.
    RNFS.mkdir.mockResolvedValue(undefined);

    await expect(ensureModelsDir()).rejects.toThrow(/models directory/i);
  });

  it('does not fail when mkdir throws because the directory already exists', async () => {
    directories.add(MODELS_DIR);
    RNFS.mkdir.mockRejectedValue(new Error('EEXIST'));

    await expect(ensureModelsDir()).resolves.toBeUndefined();
  });
});

describe('download target', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useFakeFilesystem();
    RNFS.downloadFile.mockReturnValue({
      jobId: 1,
      promise: Promise.resolve({ statusCode: 200, bytesWritten: 10 }),
    });
    RNFS.moveFile.mockResolvedValue(undefined);
    RNFS.unlink.mockResolvedValue(undefined);
  });

  it('names the file after the repo and the file, so two repos cannot collide', () => {
    const path = localPathFor('LiquidAI/LFM2.5-1.2B-Instruct-GGUF', 'model.gguf');
    expect(path).toBe(`${MODELS_DIR}/LiquidAI__LFM2.5-1.2B-Instruct-GGUF__model.gguf`);
  });

  it('downloads to a directory that always exists, then moves the file', async () => {
    await downloadModel('owner/repo', 'model.gguf').promise;

    const call = RNFS.downloadFile.mock.calls[0][0];
    // The staging file lives in the documents directory, which the OS
    // creates — the models directory is ours, and may not be there yet.
    expect(call.toFile).not.toContain('/models/');
    expect(call.toFile).toContain('.part');
    expect(call.toFile.startsWith(fs.DocumentDirectoryPath)).toBe(true);

    // ...and the finished file ends up in the models directory.
    expect(RNFS.moveFile).toHaveBeenCalledWith(
      call.toFile,
      localPathFor('owner/repo', 'model.gguf'),
    );
  });

  it('does not download again when the model is already there', async () => {
    RNFS.exists.mockResolvedValue(true);
    const path = await downloadModel('owner/repo', 'model.gguf').promise;
    expect(path).toBe(localPathFor('owner/repo', 'model.gguf'));
    expect(RNFS.downloadFile).not.toHaveBeenCalled();
  });

  it('cleans up the partial file when the download fails', async () => {
    RNFS.downloadFile.mockReturnValue({
      jobId: 1,
      promise: Promise.reject(new Error('network died')),
    });
    // exists() is false for the destination and true for the partial file.
    RNFS.exists.mockImplementation(async (p: string) =>
      p.endsWith('.part'),
    );

    await expect(
      downloadModel('owner/repo', 'model.gguf').promise,
    ).rejects.toThrow('network died');
    expect(RNFS.unlink).toHaveBeenCalled();
  });
});
