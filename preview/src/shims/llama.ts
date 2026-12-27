/** Browser stand-in for llama.rn. The preview never loads a model. */
export const initLlama = async () => {
  throw new Error('llama.rn is not available in the browser preview.');
};
export const releaseAllLlama = async () => {};
