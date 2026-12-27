# Interface preview

A browser preview of the Evorez Ai interface. It renders the **real**
components from `app/src` — the same files that go into the APK — through
[react-native-web](https://necolas.github.io/react-native-web/), so what you
see in the browser is what the phone draws.

```bash
cd preview
npm install
npm run dev      # http://localhost:4173
npm run check    # renders the built bundle in a DOM and asserts on it
```

## What it shows

| Screen | What it is |
|---|---|
| **Chat** | The header with its three controls, a conversation, and the composer |
| **Model sheet** | The model picker — only the models that are on the device |
| **Drawer** | The conversation sidebar |
| **Models tab** | The list and the RAM sort control |

Light and dark are both there; the toggle is in the top right.

## How it works

`vite.config.ts` aliases `react-native` to `react-native-web` and points the
native-only modules (`llama.rn`, the filesystem, the document picker) at small
stubs in `src/shims/`. The components on display are presentational and take
their data as props, so none of them touch the stubs.

Two details worth knowing if you change it:

- `src/shims/react-native.ts` reports the window as a **390 × 844 phone**.
  Without it the browser's viewport leaks into the components and the drawer
  decides it is a tablet.
- `scripts/check.mjs` builds the bundle and runs it in a DOM, then asserts
  that every screen renders and that the buttons actually change screens.
  A screenshot is not proof that the components mount; this is.

## It is not the app

This is a preview of the *interface*. There is no model, no inference and no
filesystem — those are native. For the real thing, build the APK:
[`docs/BUILD_APK.md`](../docs/BUILD_APK.md).
