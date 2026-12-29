/** Response validators used to make a Range resume conditional. */
export type DownloadValidator = {
  etag?: string;
  lastModified?: string;
};

/** The value HTTP If-Range expects for a known validator. */
export function ifRangeValue(validator?: DownloadValidator): string | undefined {
  return validator?.etag || validator?.lastModified;
}
