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
  cleanupStagingFiles,
  downloadModel,
  ensureModelsDir,
  localPathFor,
} from '../src/llama/downloader';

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
  RNFS.readDir.mockImplementation(async (p: string) => {
    const entries = [
      ...[...files.keys()].map(path => ({
        name: path.slice(path.lastIndexOf('/') + 1),
        path,
        size: files.get(path) ?? 0,
        isFile: () => true,
        isDirectory: () => false,
      })),
      ...[...directories].map(path => ({
        name: path.slice(path.lastIndexOf('/') + 1),
        path,
        size: 0,
        isFile: () => false,
        isDirectory: () => true,
      })),
    ];
    return entries.filter(e => e.path.startsWith(`${p}/`) || e.path === p);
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

describe('the staging files', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useFakeFilesystem();
  });

  it('removes the leftovers of an interrupted download', async () => {
    // A half-finished model is a model-sized file in the documents
    // directory. If the app is killed mid-download it stays there for
    // good, and a 20 GB model that was never going to finish quietly
    // eats the phone's storage.
    files.set(`${fs.DocumentDirectoryPath}/.owner__repo__model.gguf.1.part`, 1024);
    files.set(`${fs.DocumentDirectoryPath}/.owner__repo__model.gguf.2.part`, 2048);

    await cleanupStagingFiles();

    expect(files.size).toBe(0);
  });

  it('leaves the finished models alone', async () => {
    const model = `${MODELS_DIR}/owner__repo__model.gguf`;
    files.set(model, 1024);

    await cleanupStagingFiles();

    expect(files.has(model)).toBe(true);
  });
});

describe('download target', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useFakeFilesystem();
    RNFS.downloadFile.mockImplementation(
      ({ toFile }: { toFile: string }) => ({
        jobId: 1,
        promise: Promise.resolve({ statusCode: 200, bytesWritten: 10 }).then(
          result => {
            // The native downloader writes the file as it goes.
            files.set(toFile, 10);
            return result;
          },
        ),
      }),
    );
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

  it('does not start a second download of the same file', async () => {
    // Two entries can point at one file — the curated catalogue and the
    // Hub's own list both describe it. Two downloads of one file fight
    // over the same staging path, and the loser fails with an ENOENT
    // that looks like the disk's fault.
    const first = downloadModel('owner/repo', 'model.gguf');
    const second = downloadModel('owner/repo', 'model.gguf');

    await first.promise;
    await second.promise;

    // One native download, not two.
    expect(RNFS.downloadFile).toHaveBeenCalledTimes(1);
  });

  it('keeps a stable staging path for an interrupted attempt', async () => {
    await downloadModel('owner/repo', 'model.gguf').promise;
    // Simulate a process loss before the completed file was committed.
    files.clear();
    await downloadModel('owner/repo', 'model.gguf').promise;

    const targets = RNFS.downloadFile.mock.calls.map(
      (c: any[]) => c[0].toFile as string,
    );
    expect(targets).toHaveLength(2);
    expect(targets[0]).toBe(targets[1]);
  });

  it('retains the partial file after a transient failure for a Range retry', async () => {
    const partial = `${fs.DocumentDirectoryPath}/.owner__repo__model.gguf.part`;
    files.set(partial, 400);
    RNFS.downloadFile.mockReturnValue({
      jobId: 1,
      promise: Promise.reject(new Error('network died')),
    });
    RNFS.exists.mockImplementation(async (p: string) =>
      p === partial || directories.has(p),
    );

    await expect(
      downloadModel('owner/repo', 'model.gguf').promise,
    ).rejects.toThrow('network died');
    expect(files.has(partial)).toBe(true);
    expect(RNFS.unlink).not.toHaveBeenCalledWith(partial);
  });

  it('does not send a conditional Range header through the RNFS fallback', async () => {
    const partial = `${fs.DocumentDirectoryPath}/.owner__repo__model.gguf.part`;
    files.set(partial, 400);

    await downloadModel('owner/repo', 'model.gguf', undefined, {
      validator: { etag: '"version-1"' },
    }).promise;

    // The fallback overwrites and does not implement native Range resume.
    // It must make a full request rather than receive a partial response.
    expect(RNFS.downloadFile.mock.calls[0][0].headers).toEqual({});
  });

  it('does not invent a validator for an unversioned partial file', async () => {
    const partial = `${fs.DocumentDirectoryPath}/.owner__repo__model.gguf.part`;
    files.set(partial, 400);

    await downloadModel('owner/repo', 'model.gguf').promise;

    expect(RNFS.downloadFile.mock.calls[0][0].headers).toEqual({});
  });

  it('passes response validators to the persistent queue callback', async () => {
    const onValidator = jest.fn();
    RNFS.downloadFile.mockImplementation((options: any) => {
      options.begin?.({
        contentLength: 10,
        bytesWritten: 0,
        headers: { etag: '"version-2"', 'last-modified': 'today' },
      });
      return {
        jobId: 1,
        promise: Promise.resolve({ statusCode: 200, bytesWritten: 10 }).then(
          result => {
            files.set(options.toFile, 10);
            return result;
          },
        ),
      };
    });

    await downloadModel('owner/repo', 'model.gguf', undefined, {
      onValidator,
    }).promise;

    expect(onValidator).toHaveBeenCalledWith({
      etag: '"version-2"',
      lastModified: 'today',
    });
  });

  it('rejects an unexpected partial response from the fallback', async () => {
    RNFS.downloadFile.mockReturnValue({
      jobId: 1,
      promise: Promise.resolve({ statusCode: 206, bytesWritten: 400 }),
    });

    await expect(
      downloadModel('owner/repo', 'model.gguf').promise,
    ).rejects.toThrow(/only part of the model/);
    expect(files.has(localPathFor('owner/repo', 'model.gguf'))).toBe(false);
  });

  it('discards the partial file when the user cancels', async () => {
    const partial = `${fs.DocumentDirectoryPath}/.owner__repo__model.gguf.part`;
    files.set(partial, 400);
    let rejectDownload!: (error: Error) => void;
    RNFS.downloadFile.mockReturnValue({
      jobId: 1,
      promise: new Promise((_resolve, reject) => {
        rejectDownload = reject;
      }),
    });
    RNFS.stopDownload.mockImplementation(() => {
      rejectDownload(new Error('Download cancelled'));
    });
    RNFS.exists.mockImplementation(async (p: string) =>
      p === partial || directories.has(p),
    );

    const handle = downloadModel('owner/repo', 'model.gguf');
    await new Promise(resolve => setTimeout(resolve, 0));
    handle.cancel();
    await expect(handle.promise).rejects.toThrow('Download cancelled');
    expect(files.has(partial)).toBe(false);
  });
});

describe('download verification (section 07)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useFakeFilesystem();
    RNFS.downloadFile.mockImplementation(
      ({ toFile }: { toFile: string }) => ({
        jobId: 7,
        promise: Promise.resolve({ statusCode: 200, bytesWritten: 10 }).then(
          result => {
            files.set(toFile, 10);
            return result;
          },
        ),
      }),
    );
    RNFS.read.mockImplementation(async () => 'GGUF');
    RNFS.hash.mockImplementation(async () => 'abc123');
  });

  it('commits a file whose size, magic and hash all match', async () => {
    const saved = await downloadModel('owner/repo', 'model.gguf', undefined, {
      expectedSizeBytes: 10,
      expectedSha256: 'ABC123',
    }).promise;
    expect(saved).toBe(localPathFor('owner/repo', 'model.gguf'));
    expect(files.has(saved)).toBe(true);
  });

  it('discards a truncated download (wrong size)', async () => {
    await expect(
      downloadModel('owner/repo', 'model.gguf', undefined, {
        expectedSizeBytes: 999,
      }).promise,
    ).rejects.toThrow(/wrong size/);
    expect(files.has(localPathFor('owner/repo', 'model.gguf'))).toBe(false);
  });

  it('discards whatever is not a GGUF file', async () => {
    RNFS.read.mockImplementation(async () => '<htm');
    await expect(
      downloadModel('owner/repo', 'model.gguf').promise,
    ).rejects.toThrow(/not a GGUF/);
    expect(files.has(localPathFor('owner/repo', 'model.gguf'))).toBe(false);
  });

  it('discards a file whose hash does not match the published one', async () => {
    RNFS.hash.mockImplementation(async () => 'deadbeef');
    await expect(
      downloadModel('owner/repo', 'model.gguf', undefined, {
        expectedSha256: 'abc123',
      }).promise,
    ).rejects.toThrow(/does not match the published hash/);
    expect(files.has(localPathFor('owner/repo', 'model.gguf'))).toBe(false);
  });

  it('fails closed when hashing itself fails', async () => {
    RNFS.hash.mockImplementation(async () => {
      throw new Error('native hash unavailable');
    });
    await expect(
      downloadModel('owner/repo', 'model.gguf', undefined, {
        expectedSha256: 'abc123',
      }).promise,
    ).rejects.toThrow(/could not be verified/);
    expect(files.has(localPathFor('owner/repo', 'model.gguf'))).toBe(false);
  });

  it('skips the hash check when no trusted hash is known', async () => {
    RNFS.hash.mockImplementation(async () => {
      throw new Error('must not be called');
    });
    const saved = await downloadModel('owner/repo', 'model.gguf').promise;
    expect(files.has(saved)).toBe(true);
    expect(RNFS.hash).not.toHaveBeenCalled();
  });

  it('quarantines a split GGUF instead of loading only its first shard', async () => {
    const partial = `${fs.DocumentDirectoryPath}/.owner__repo__model.gguf.part`;
    files.set(partial, 10);
    RNFS.readDir.mockImplementation(async (path: string) =>
      path === MODELS_DIR
        ? [
            {
              name: 'owner__repo__model.gguf.1',
              path: `${MODELS_DIR}/owner__repo__model.gguf.1`,
              size: 10,
              isFile: () => true,
              isDirectory: () => false,
            },
          ]
        : [],
    );

    await expect(downloadModel('owner/repo', 'model.gguf').promise).rejects.toThrow(
      /split across multiple files/,
    );
    expect(files.has(localPathFor('owner/repo', 'model.gguf'))).toBe(false);
    expect(files.has(`${partial}.quarantine`)).toBe(true);
  });

  it('fails closed when split-file inspection cannot list the library', async () => {
    RNFS.readDir.mockRejectedValue(new Error('EIO: directory unavailable'));

    await expect(downloadModel('owner/repo', 'model.gguf').promise).rejects.toThrow(
      /Could not verify that the download is a single GGUF/,
    );
    expect(files.has(localPathFor('owner/repo', 'model.gguf'))).toBe(false);
    expect(RNFS.moveFile).not.toHaveBeenCalledWith(
      expect.anything(),
      localPathFor('owner/repo', 'model.gguf'),
    );
  });

  it('does not delete an existing destination during a commit race', async () => {
    const destination = localPathFor('owner/repo', 'model.gguf');
    const partial = `${fs.DocumentDirectoryPath}/.owner__repo__model.gguf.part`;
    RNFS.moveFile.mockImplementation(async (from: string, to: string) => {
      if (to === destination) {
        files.set(destination, 999);
        throw new Error('EXDEV: destination appeared');
      }
      files.set(to, files.get(from) ?? 10);
      files.delete(from);
    });

    await expect(downloadModel('owner/repo', 'model.gguf').promise).rejects.toThrow(
      /already exists at this destination/,
    );
    expect(files.get(destination)).toBe(999);
    expect(RNFS.unlink).not.toHaveBeenCalledWith(destination);
    expect(files.has(`${partial}.quarantine`)).toBe(true);
  });
});
