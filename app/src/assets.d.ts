declare module '*.png' {
  /** React Native resolves a static image import to an asset id. */
  const assetId: number;
  export default assetId;
}
