/**
 * react-native-web, with one change.
 *
 * This is a preview of a *phone* app, so the window is reported as a
 * phone: 390 × 844 points. Without this the browser's own viewport leaks
 * into the components — the drawer would decide it is a tablet and render
 * as a permanent sidebar instead of the phone's sheet.
 *
 * Everything else is react-native-web, untouched.
 */
export * from 'react-native-web';

import type { Dimensions } from 'react-native-web';

const PHONE: Dimensions = {
  width: 390,
  height: 844,
  scale: 3,
  fontScale: 1,
};

export function useWindowDimensions(): Dimensions {
  return PHONE;
}
