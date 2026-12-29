/** Response validators used to make a Range resume conditional. */
export type DownloadValidator = {
  etag?: string;
  lastModified?: string;
};

/** A begin event without either validator clears the previous saved value. */
export type ValidatorUpdate = DownloadValidator | undefined;

/** The value HTTP If-Range expects for a known validator. */
export function ifRangeValue(validator?: DownloadValidator): string | undefined {
  // If-Range requires a strong entity-tag. A weak ETag must not authorize
  // appending to a partial file; Last-Modified remains a usable fallback.
  const etag = validator?.etag?.trim();
  if (etag && !/^W\//i.test(etag)) return etag;
  return validator?.lastModified?.trim() || undefined;
}
