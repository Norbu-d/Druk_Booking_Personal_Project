/**
 * Web preview only (design checks in a browser): memory, never localStorage, so a refresh token is not left
 * readable on disk. Signing in again after a reload is expected there.
 */
const memory = new Map<string, string>();
export const getItem = async (key: string) => memory.get(key) ?? null;
export const setItem = async (key: string, value: string) => void memory.set(key, value);
export const deleteItem = async (key: string) => void memory.delete(key);
