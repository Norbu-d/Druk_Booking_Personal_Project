import { useSyncExternalStore } from 'react';
import { getUser, subscribe } from './session';

/** The signed-in user (null when signed out); re-renders on sign-in, refresh and sign-out. */
export function useUser() {
  return useSyncExternalStore(subscribe, getUser, getUser);
}
