/**
 * Jest mocks for the native modules Evorez Ai depends on.
 *
 * llama.rn, the filesystem module and the document picker are native
 * modules — they don't exist in the Node test environment, so we stub the
 * minimum surface the app touches.
 */

jest.mock('llama.rn', () => ({
  initLlama: jest.fn(async () => ({
    contextId: 1,
    model: { desc: 'mock', size: 1024, nParams: 1000 },
    completion: jest.fn(async () => ({
      text: 'hello',
      content: 'hello',
      tool_calls: [],
      tokens_predicted: 2,
    })),
    stopCompletion: jest.fn(async () => {}),
    release: jest.fn(async () => {}),
  })),
  releaseAllLlama: jest.fn(async () => {}),
}));

jest.mock('@dr.pogodin/react-native-fs', () => ({
  DocumentDirectoryPath: '/tmp/documents',
  CachesDirectoryPath: '/tmp/caches',
  exists: jest.fn(async () => false),
  mkdir: jest.fn(async () => {}),
  unlink: jest.fn(async () => {}),
  moveFile: jest.fn(async () => {}),
  copyFile: jest.fn(async () => {}),
  readFile: jest.fn(async () => ''),
  // Default staged-file reads start with the GGUF magic so download
  // verification passes for the fake filesystem; suites that model a
  // specific header override this per test.
  read: jest.fn(async () => 'GGUF'),
  writeFile: jest.fn(async () => {}),
  hash: jest.fn(async () => ''),
  readDir: jest.fn(async () => []),
  stat: jest.fn(async () => ({ size: 0 })),
  getFSInfo: jest.fn(async () => ({
    totalSpace: 64 * 1024 * 1024 * 1024,
    freeSpace: 10 * 1024 * 1024 * 1024,
  })),
  downloadFile: jest.fn(() => ({
    jobId: 1,
    promise: Promise.resolve({ statusCode: 200, bytesWritten: 1 }),
  })),
  stopDownload: jest.fn(),
}));

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => {}),
  removeItem: jest.fn(async () => {}),
}));

jest.mock('@react-native-documents/picker', () => ({
  pick: jest.fn(async () => [{ uri: 'file:///tmp/model.gguf', name: 'model.gguf' }]),
  keepLocalCopy: jest.fn(async () => [
    { status: 'success', localUri: 'file:///tmp/copy.gguf' },
  ]),
}));

// No test may touch the network.
//
// The Models screen asks HuggingFace for the real byte size of every
// curated model when it mounts. Left alone, the test run makes a dozen
// live HTTPS requests: it passes on a machine that cannot reach the Hub
// (the request fails instantly) and fails on one that can (the responses
// arrive after the test has finished and update a component that is no
// longer mounted).
//
// A canned empty repo tree is enough: the app is built to carry on when a
// lookup fails, and "we do not know the size" is exactly the case the
// sorting code has to handle anyway.
global.fetch = jest.fn(async () => ({
  ok: true,
  status: 200,
  json: async () => [],
}));

// react-native-safe-area-context reaches for TurboModule feature flags that
// don't exist under the Node test preset.
jest.mock('react-native-safe-area-context', () => {
  const React = require('react');
  const insets = { top: 0, right: 0, bottom: 0, left: 0 };
  const frame = { x: 0, y: 0, width: 390, height: 844 };
  return {
    SafeAreaProvider: ({ children }) => children,
    SafeAreaView: ({ children }) =>
      React.createElement('SafeAreaView', null, children),
    SafeAreaInsetsContext: React.createContext(insets),
    useSafeAreaInsets: () => insets,
    useSafeAreaFrame: () => frame,
    initialWindowMetrics: { insets, frame },
  };
});
