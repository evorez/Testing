/** Browser stand-in for the filesystem module. */
export const DocumentDirectoryPath = '/tmp/documents';
export const CachesDirectoryPath = '/tmp/caches';
export const exists = async (_p: string) => false;
export const mkdir = async (_p: string) => {};
export const unlink = async (_p: string) => {};
export const moveFile = async (_from: string, _to: string) => {};
export const copyFile = async (_from: string, _to: string) => {};
export const readFile = async (_p: string, _encoding?: string) => '';
export const writeFile = async (_p: string, _content: string, _encoding?: string) => {};
export const hash = async (_p: string, _algorithm: string) => '';
export const read = async (_p: string) => '';
export const readDir = async (_p: string) => [];
export const stat = async (_p: string) => ({ size: 0, isDirectory: () => true, isFile: () => false });
export const getFSInfo = async () => ({ totalSpace: 1, freeSpace: 1 });
export const freeDiskBytes = async () => 1;
export const downloadFile = () => ({ jobId: 1, promise: Promise.resolve({ statusCode: 200, bytesWritten: 0 }) });
export const stopDownload = () => {};
