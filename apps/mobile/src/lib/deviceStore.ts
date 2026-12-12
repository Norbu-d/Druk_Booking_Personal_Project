import * as SecureStore from 'expo-secure-store';

/** Small encrypted key-value store on the phone (Keychain / Keystore). The web preview swaps in deviceStore.web.ts. */
export const getItem = (key: string) => SecureStore.getItemAsync(key);
export const setItem = (key: string, value: string) => SecureStore.setItemAsync(key, value);
export const deleteItem = (key: string) => SecureStore.deleteItemAsync(key);
