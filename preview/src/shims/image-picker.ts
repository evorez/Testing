/** Browser stand-in for the native camera/photo-library picker. */
export type PhotoQuality = 'low' | 'medium' | 'high';

const cancelled = async () => ({ didCancel: true, assets: [] });

export const launchCamera = cancelled;
export const launchImageLibrary = cancelled;
