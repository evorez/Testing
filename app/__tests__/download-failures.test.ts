/**
 * The failures this guards against are the ones a user actually hit.
 *
 * The reported one was:
 *
 *   ENOENT: /data/user/0/<pkg>/files/.local__Muse-Glimmer….gguf.part:
 *   open failed: ENOENT (No such file or directory)
 *
 * and the message hid the real cause. The native downloader writes
 * whatever the server sends it and reports the status code back rather
 * than failing, so a 404 — which is what the Hub answers for a repo
 * called "local/…" — produced *no file at all* and no error. The app
 * then tried to move a file that had never been created, and the
 * resulting ENOENT was the only thing the user ever saw.
 *
 * So: the status code has to be checked, the failure has to say what
 * went wrong, and the partial file has to be cleaned up.
 */

import * as fs from '../src/llama/fs';
import {
  MODELS_DIR,
  deleteLocalModel,
  downloadModel,
  importModelFile,
  isImportedModel,
  localPathFor,
  modelLocalPath,
} from '../src/llama/downloader';
import type { ModelEntry } from '../src/types';

const RNFS = require('@dr.pogodin/react-native-fs');

/** A tiny in-memory filesystem so the mocks behave like the real module. */
let directories = new Set<string>();
/** Files that exist, and how big they are. */
let files = new Map<string, number>();

function useFakeFilesystem() {
  directories = new Set<string>();
  files = new Map();
  RNFS.exists.mockImplementation(
    async (p: string) => directories.has(p) || files.has(p),
  );
  RNFS.stat.mockImplementation(async (p: string) => {
    if (files.has(p)) {
      const size = files.get(p) as number;
      return { size, isDirectory: () => false, isFile: () => true };
    }
    if (!directories.has(p)) throw new Error('ENOENT');
    return { size: 0, isDirectory: () => true, isFile: () => false };
  });
  RNFS.mkdir.mockImplementation(async (p: string) => {
    directories.add(p);
  });
  RNFS.moveFile.mockImplementation(async (from: string, to: string) => {
    files.set(to, files.get(from) ?? 0);
    files.delete(from);
  });
  RNFS.copyFile.mockImplementation(async (from: string, to: string) => {
    files.set(to, files.get(from) ?? 0);
  });
  RNFS.unlink.mockImplementation(async (p: string) => {
    files.delete(p);
    directories.delete(p);
  });
}

describe('a download the server refuses', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useFakeFilesystem();
    RNFS.moveFile.mockResolvedValue(undefined);
    RNFS.unlink.mockResolvedValue(undefined);
  });

  it('fails when the Hub answers 404, and says which repo was missing', async () => {
    // This is what the native module does for a 404: it resolves, with
    // the status code and the error page, and writes no file.
    RNFS.downloadFile.mockReturnValue({
      jobId: 1,
      promise: Promise.resolve({
        statusCode: 404,
        bytesWritten: 0,
        body: '<html><body><h1>Repository not found</h1></body></html>',
      }),
    });

    await expect(
      downloadModel('local/Muse-Glimmer.gguf', 'Muse-Glimmer.gguf').promise,
    ).rejects.toThrow(/404/);
  });

  it('does not try to move a file that was never written', async () => {
    RNFS.downloadFile.mockReturnValue({
      jobId: 1,
      promise: Promise.resolve({
        statusCode: 404,
        bytesWritten: 0,
        body: 'not found',
      }),
    });

    await expect(
      downloadModel('owner/repo', 'model.gguf').promise,
    ).rejects.toThrow();
    expect(RNFS.moveFile).not.toHaveBeenCalled();
  });

  it('cleans up the partial file so a retry starts from scratch', async () => {
    RNFS.downloadFile.mockReturnValue({
      jobId: 1,
      promise: Promise.resolve({ statusCode: 404, bytesWritten: 0, body: '' }),
    });
    // The partial file exists — the native downloader may have created it
    // before the response came back.
    RNFS.exists.mockImplementation(async (p: string) => p.endsWith('.part'));

    await expect(
      downloadModel('owner/repo', 'model.gguf').promise,
    ).rejects.toThrow();
    expect(RNFS.unlink).toHaveBeenCalled();
  });

  it('explains a gated repo, which is a different problem from a missing one', async () => {
    RNFS.downloadFile.mockReturnValue({
      jobId: 1,
      promise: Promise.resolve({ statusCode: 403, bytesWritten: 0, body: '' }),
    });

    await expect(
      downloadModel('owner/gated', 'model.gguf').promise,
    ).rejects.toThrow(/gated/i);
  });

  it('still succeeds for a 2xx response', async () => {
    // A 2xx means the native downloader wrote the file. The mock has to
    // do the same, or the app is right to complain that nothing arrived.
    RNFS.downloadFile.mockImplementation(({ toFile }: { toFile: string }) => ({
      jobId: 1,
      promise: Promise.resolve({ statusCode: 200, bytesWritten: 1234 }).then(
        result => {
          files.set(toFile, 1234);
          return result;
        },
      ),
    }));

    const path = await downloadModel('owner/repo', 'model.gguf').promise;
    expect(path).toBe(localPathFor('owner/repo', 'model.gguf'));
    expect(RNFS.moveFile).toHaveBeenCalled();
  });

  it('says the download produced nothing instead of failing on a move', async () => {
    // The native module resolves, writes no file, and reports 200. The
    // old code went straight to the move and reported a raw ENOENT about
    // a file the person had never heard of.
    RNFS.downloadFile.mockReturnValue({
      jobId: 1,
      promise: Promise.resolve({ statusCode: 200, bytesWritten: 0 }),
    });

    await expect(
      downloadModel('owner/repo', 'model.gguf').promise,
    ).rejects.toThrow(/without saving a file/i);
    expect(RNFS.moveFile).not.toHaveBeenCalled();
  });
});

describe('where a model actually is', () => {
  const imported: ModelEntry = {
    id: 'local:Muse-Glimmer.gguf',
    name: 'Muse-Glimmer',
    repo: 'local/Muse-Glimmer.gguf',
    file: 'Muse-Glimmer.gguf',
    params: '30B',
    quant: 'Q4',
    family: 'llama',
    license: 'unknown',
    uncensored: false,
    localPath: `${MODELS_DIR}/imported__Muse-Glimmer.gguf`,
  };

  const catalog: ModelEntry = {
    id: 'owner/repo@model.gguf',
    name: 'LFM2.5',
    repo: 'owner/repo',
    file: 'model.gguf',
    params: '1.2B',
    quant: 'Q4_K_M',
    family: 'lfm2',
    license: 'apache',
    uncensored: false,
  };

  it('finds a downloaded model under its repo-and-file name', () => {
    expect(modelLocalPath(catalog)).toBe(localPathFor('owner/repo', 'model.gguf'));
  });

  it('finds an imported model under the name it was imported as', () => {
    // The imported file is at imported__…, not at local__…__… — looking
    // in the wrong place is what made an imported model look missing.
    expect(modelLocalPath(imported)).toBe(`${MODELS_DIR}/imported__Muse-Glimmer.gguf`);
    expect(modelLocalPath(imported)).not.toBe(localPathFor(imported.repo, imported.file));
  });

  it('knows which models cannot be downloaded', () => {
    expect(isImportedModel(imported)).toBe(true);
    expect(isImportedModel(catalog)).toBe(false);
  });

  it('deletes an imported model from the place it actually occupies', async () => {
    jest.clearAllMocks();
    useFakeFilesystem();
    directories.add(imported.localPath!);
    RNFS.unlink.mockResolvedValue(undefined);

    await deleteLocalModel(imported);
    expect(RNFS.unlink).toHaveBeenCalledWith(
      `${MODELS_DIR}/imported__Muse-Glimmer.gguf`,
    );
  });
});

describe('download progress', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useFakeFilesystem();
    RNFS.moveFile.mockResolvedValue(undefined);
    RNFS.unlink.mockResolvedValue(undefined);
  });

  it('reports the speed over the last interval, not since the start', async () => {
    const seen: number[] = [];
    // The native progress event carries the byte counts, not the numbers
    // themselves.
    let emit: ((event: { bytesWritten: number; contentLength: number }) => void) | undefined;
    let started: (() => void) | undefined;

    const called = new Promise<void>(resolve => {
      started = resolve;
    });

    RNFS.downloadFile.mockImplementation((options: any) => {
      emit = options.progress;
      started?.();
      return {
        jobId: 1,
        promise: Promise.resolve({ statusCode: 200, bytesWritten: 300 }).then(
          result => {
            files.set(options.toFile, 300);
            return result;
          },
        ),
      };
    });

    const handle = downloadModel('owner/repo', 'model.gguf', p => {
      seen.push(p.speed);
    });

    // The download only starts once the directory and the destination have
    // been checked, so wait for it to begin.
    await called;

    // Two updates: the first one has no previous sample to compare with,
    // the second is a real rate over the interval between them.
    emit?.({ bytesWritten: 100, contentLength: 300 });
    const atFirst = Date.now();
    await new Promise(r => setTimeout(r, 20));
    emit?.({ bytesWritten: 300, contentLength: 300 });
    const atSecond = Date.now();
    await handle.promise;

    expect(seen.length).toBeGreaterThanOrEqual(2);
    expect(seen[0]).toBe(0);

    // The last sample must be a rate over the *interval* between the two
    // samples — 200 bytes in that time. The interval is measured rather
    // than assumed to be 20ms: on a loaded machine the sleep takes
    // longer, and a fixed number of bytes per second would then be the
    // wrong expectation.
    const intervalSeconds = Math.max((atSecond - atFirst) / 1000, 0.001);
    const expected = 200 / intervalSeconds;
    expect(seen[seen.length - 1]).toBeGreaterThan(expected * 0.8);
    expect(seen[seen.length - 1]).toBeLessThan(expected * 1.5);
  });

  it('keeps the total at zero when the server does not say how big the file is', async () => {
    const totals: number[] = [];

    RNFS.downloadFile.mockImplementation((options: any) => {
      options.progress({ bytesWritten: 1024, contentLength: -1 });
      return {
        jobId: 1,
        promise: Promise.resolve({ statusCode: 200, bytesWritten: 1024 }).then(
          result => {
            files.set(options.toFile, 1024);
            return result;
          },
        ),
      };
    });

    const handle = downloadModel('owner/repo', 'model.gguf', p => {
      totals.push(p.total);
    });
    await handle.promise;

    expect(totals[0]).toBe(0);
  });
});

describe('cancelling a download', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useFakeFilesystem();
    RNFS.moveFile.mockResolvedValue(undefined);
    RNFS.unlink.mockResolvedValue(undefined);
  });

  it('says it was cancelled, not "Download has been aborted"', async () => {
    // The native job throws "Download has been aborted" when it is
    // stopped. That is not something to show a person.
    let reject: ((reason: Error) => void) | undefined;
    RNFS.downloadFile.mockReturnValue({
      jobId: 1,
      promise: new Promise((_resolve, r) => {
        reject = r;
      }),
    });

    const handle = downloadModel('owner/repo', 'model.gguf');
    // Let the asynchronous directory checks reach the native start before
    // cancelling, just as they do on a device.
    await new Promise(resolve => setTimeout(resolve, 0));
    handle.cancel();
    reject?.(new Error('Download has been aborted'));

    await expect(handle.promise).rejects.toThrow('Download cancelled');
  });

  it('does not move a cancelled download into place', async () => {
    let reject: ((reason: Error) => void) | undefined;
    RNFS.downloadFile.mockReturnValue({
      jobId: 1,
      promise: new Promise((_resolve, r) => {
        reject = r;
      }),
    });

    const handle = downloadModel('owner/repo', 'model.gguf');
    // Let the asynchronous directory checks reach the native start before
    // cancelling, just as they do on a device.
    await new Promise(resolve => setTimeout(resolve, 0));
    handle.cancel();
    reject?.(new Error('Download has been aborted'));

    await expect(handle.promise).rejects.toThrow();
    expect(RNFS.moveFile).not.toHaveBeenCalled();
  });
});

describe('importing a model', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useFakeFilesystem();
    RNFS.moveFile.mockResolvedValue(undefined);
    RNFS.unlink.mockResolvedValue(undefined);
    RNFS.copyFile.mockResolvedValue(undefined);
    RNFS.readDir.mockResolvedValue([]);
  });

  it('moves the staged file instead of copying it', async () => {
    // The picker has already put a copy of the file in the app's own
    // storage. Copying it again left two copies of a model that can be
    // several gigabytes.
    const staged = `${fs.DocumentDirectoryPath}/a1b2c3/Muse.gguf`;

    const destination = await importModelFile(`file://${staged}`, 'Muse.gguf');

    expect(destination).toBe(`${MODELS_DIR}/imported__Muse.gguf`);
    expect(RNFS.moveFile).toHaveBeenCalledWith(staged, destination);
    expect(RNFS.copyFile).not.toHaveBeenCalled();
  });

  it('falls back to a copy when the file cannot be moved', async () => {
    RNFS.moveFile.mockRejectedValue(new Error('EXDEV: cross-device link'));
    const staged = `${fs.DocumentDirectoryPath}/a1b2c3/Muse.gguf`;

    const destination = await importModelFile(`file://${staged}`, 'Muse.gguf');

    expect(RNFS.copyFile).toHaveBeenCalledWith(staged, destination);
    // The staged copy is taken away, so the file is not stored twice.
    expect(RNFS.unlink).toHaveBeenCalledWith(staged);
  });

  it('decodes the percent-escapes the picker puts in a file:// URI', async () => {
    // The picker hands back a URL-encoded URI, so a file whose name has a
    // space in it comes back as "My%20Model.gguf" — which is not a path
    // anything can open.
    const staged = `${fs.DocumentDirectoryPath}/a1b2c3/My Model.gguf`;
    RNFS.exists.mockImplementation(async (p: string) => p === staged);

    const destination = await importModelFile(
      `file://${fs.DocumentDirectoryPath}/a1b2c3/My%20Model.gguf`,
      'My Model.gguf',
    );

    expect(destination).toBe(`${MODELS_DIR}/imported__My_Model.gguf`);
    expect(RNFS.moveFile).toHaveBeenCalledWith(staged, destination);
  });

  it('leaves a name that really does contain a percent sign alone', async () => {
    // "100% done.gguf" encodes to "100%25 done.gguf". The decoded name
    // is the one on the device, so that is the one to use.
    const staged = `${fs.DocumentDirectoryPath}/a1b2c3/100% done.gguf`;
    RNFS.exists.mockImplementation(async (p: string) => p === staged);

    await importModelFile(
      `file://${fs.DocumentDirectoryPath}/a1b2c3/100%25 done.gguf`,
      '100% done.gguf',
    );

    expect(RNFS.moveFile).toHaveBeenCalledWith(
      staged,
      `${MODELS_DIR}/imported__100__done.gguf`,
    );
  });

  it('removes the empty folder the picker staged the file in', async () => {
    const staged = `${fs.DocumentDirectoryPath}/a1b2c3/Muse.gguf`;

    await importModelFile(`file://${staged}`, 'Muse.gguf');

    expect(RNFS.unlink).toHaveBeenCalledWith(
      `${fs.DocumentDirectoryPath}/a1b2c3`,
    );
  });

  it('leaves a folder that still has something in it', async () => {
    RNFS.readDir.mockResolvedValue([
      { name: 'other.gguf', path: 'x', size: 1, isFile: () => true, isDirectory: () => false },
    ] as any);
    const staged = `${fs.DocumentDirectoryPath}/a1b2c3/Muse.gguf`;

    await importModelFile(`file://${staged}`, 'Muse.gguf');

    expect(RNFS.unlink).not.toHaveBeenCalledWith(
      `${fs.DocumentDirectoryPath}/a1b2c3`,
    );
  });
});

describe('the filesystem wrapper', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('turns a non-2xx answer into a failure instead of a silent success', async () => {
    RNFS.downloadFile.mockReturnValue({
      jobId: 7,
      promise: Promise.resolve({ statusCode: 500, bytesWritten: 0, body: 'boom' }),
    });

    await expect(
      fs.downloadFile('https://example.test/x', '/tmp/x').promise,
    ).rejects.toBeInstanceOf(fs.DownloadStatusError);
  });

  it('clears a fallback validator until the full file succeeds', async () => {
    let finish!: (result: { statusCode: number; bytesWritten: number }) => void;
    const onValidator = jest.fn();
    RNFS.downloadFile.mockImplementation((options: any) => {
      options.begin?.({
        contentLength: 42,
        bytesWritten: 0,
        headers: { etag: '"new-version"' },
      });
      return {
        jobId: 7,
        promise: new Promise<{ statusCode: number; bytesWritten: number }>(
          resolve => {
            finish = resolve;
          },
        ),
      };
    });

    const handle = fs.downloadFile(
      'https://example.test/x',
      '/tmp/x',
      { onValidator },
    );
    expect(onValidator).toHaveBeenLastCalledWith(undefined);

    finish({ statusCode: 200, bytesWritten: 42 });
    await handle.promise;
    expect(onValidator).toHaveBeenLastCalledWith({ etag: '"new-version"' });
  });

  it('passes a good download through', async () => {
    RNFS.downloadFile.mockReturnValue({
      jobId: 7,
      promise: Promise.resolve({ statusCode: 200, bytesWritten: 42 }),
    });

    const result = await fs.downloadFile('https://example.test/x', '/tmp/x').promise;
    expect(result).toEqual({ statusCode: 200, bytesWritten: 42 });
  });
});
