/** Browser stand-in for AsyncStorage — an in-memory map. */
const store = new Map<string, string>();
export const getItem = async (k: string) => store.get(k) ?? null;
export const setItem = async (k: string, v: string) => {
  store.set(k, v);
};
export const removeItem = async (k: string) => {
  store.delete(k);
};
export default { getItem, setItem, removeItem };
