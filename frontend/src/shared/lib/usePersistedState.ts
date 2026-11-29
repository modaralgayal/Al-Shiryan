import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';

// Drafts live in sessionStorage: they survive navigating between pages in this tab,
// are never shared between tabs, and are wiped when the browser session ends.
const PREFIX = 'aorta-draft:';

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

function readDraft<T>(key: string, fallback: T): T {
  try {
    const raw = storage()?.getItem(PREFIX + key);
    return raw === null || raw === undefined ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

/** True when any draft whose key starts with `prefix` has been saved in this session. */
export function hasDraft(prefix: string): boolean {
  try {
    const s = storage();
    if (!s) return false;
    for (let i = 0; i < s.length; i++) {
      if (s.key(i)?.startsWith(PREFIX + prefix)) return true;
    }
    return false;
  } catch {
    return false;
  }
}

/** Removes every saved draft whose key starts with `prefix` (use '' to remove all). */
export function clearDrafts(prefix: string): void {
  try {
    const s = storage();
    if (!s) return;
    const doomed: string[] = [];
    for (let i = 0; i < s.length; i++) {
      const k = s.key(i);
      if (k?.startsWith(PREFIX + prefix)) doomed.push(k);
    }
    doomed.forEach((k) => s.removeItem(k));
  } catch {
    /* storage unavailable: nothing to clear */
  }
}

/** Like useState, but the value is mirrored to sessionStorage so it survives remounts. */
export function usePersistedState<T>(key: string, initial: T): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => readDraft(key, initial));
  useEffect(() => {
    try {
      storage()?.setItem(PREFIX + key, JSON.stringify(value));
    } catch {
      /* quota or disabled storage: the form still works, it just won't persist */
    }
  }, [key, value]);
  return [value, setValue];
}
