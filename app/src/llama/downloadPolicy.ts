export type DownloadNetworkPolicy = 'any' | 'wifi-only' | 'ask-mobile';
export type NetworkConnectionKind = 'wifi' | 'mobile' | 'other' | 'unknown';

export type NetworkConnection = {
  kind: NetworkConnectionKind;
  /** True when the OS reports a metered connection. */
  metered?: boolean;
};

export type DownloadNetworkDecision = {
  allowed: boolean;
  requiresConfirmation: boolean;
  reason: string;
};

/**
 * Pure network policy shared by the download screen and tests.
 *
 * `unknown` is not silently treated as Wi-Fi. It remains allowed only
 * for the backwards-compatible `any` policy; Wi-Fi-only fails closed,
 * and ask-mobile asks before using a connection that may be metered.
 */
export function evaluateDownloadNetwork(
  policy: DownloadNetworkPolicy,
  connection: NetworkConnection,
): DownloadNetworkDecision {
  if (policy === 'wifi-only' && connection.kind !== 'wifi') {
    return {
      allowed: false,
      requiresConfirmation: false,
      reason:
        connection.kind === 'unknown'
          ? 'Wi-Fi could not be confirmed. Connect to Wi-Fi and try again.'
          : 'This download requires Wi-Fi. Connect to Wi-Fi and try again.',
    };
  }
  if (
    policy === 'ask-mobile' &&
    (connection.kind === 'mobile' || connection.metered === true)
  ) {
    return {
      allowed: true,
      requiresConfirmation: true,
      reason: 'This connection may use mobile data. Confirm before downloading.',
    };
  }
  return {
    allowed: true,
    requiresConfirmation: false,
    reason:
      connection.kind === 'unknown'
        ? 'The connection type is unknown; the download can be retried when connectivity is available.'
        : 'Download allowed by the selected network policy.',
  };
}

export function formatDownloadEta(
  received: number,
  total: number,
  bytesPerSecond: number,
): string | null {
  if (total <= 0 || received < 0 || received >= total || bytesPerSecond <= 0) {
    return null;
  }
  const seconds = Math.max(0, Math.ceil((total - received) / bytesPerSecond));
  if (seconds < 60) return `~${seconds}s remaining`;
  const minutes = Math.ceil(seconds / 60);
  return `~${minutes} min remaining`;
}
