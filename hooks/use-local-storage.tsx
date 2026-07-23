import { useState, useCallback, useEffect, useRef } from 'react';

// Get the initial value synchronously during initialization
function getStoredValue<T>(key: string, defaultValue: T): T {
  // Always return defaultValue on server-side
  if (typeof window === 'undefined') return defaultValue;

  const item = localStorage.getItem(key);
  if (!item) return defaultValue;

  // Handle special case for undefined
  if (item === 'undefined') return defaultValue;

  try {
    return JSON.parse(item);
  } catch {
    return item as unknown as T;
  }
}

function persistValue<T>(key: string, nextValue: T) {
  if (typeof window === 'undefined') return;

  if (nextValue === undefined) {
    localStorage.removeItem(key);
  } else {
    localStorage.setItem(key, JSON.stringify(nextValue));
  }

  // Dispatch custom event for same-tab synchronization
  window.dispatchEvent(
    new CustomEvent('localStorage-change', {
      detail: { key, value: nextValue },
    }),
  );
}

export function useLocalStorage<T>(key: string, defaultValue: T): [T, (value: T | ((val: T) => T)) => void] {
  // Initialize with the stored value immediately
  const [storedValue, setStoredValue] = useState<T>(() => getStoredValue(key, defaultValue));
  const valueRef = useRef(storedValue);
  valueRef.current = storedValue;

  // Skip re-applying the value we just wrote (avoids redundant setState from our own event).
  const lastWrittenRef = useRef<T | undefined>(undefined);

  // Listen for storage changes from other components/tabs
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === key && e.newValue !== null) {
        try {
          const newValue = JSON.parse(e.newValue) as T;
          valueRef.current = newValue;
          setStoredValue(newValue);
        } catch {
          // If parsing fails, use the raw value
          const newValue = e.newValue as unknown as T;
          valueRef.current = newValue;
          setStoredValue(newValue);
        }
      }
    };

    // Listen for custom events (for same-tab updates)
    const handleCustomStorageChange = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (detail?.key !== key) return;
      if (detail.value === lastWrittenRef.current) return;
      valueRef.current = detail.value;
      setStoredValue(detail.value);
    };

    window.addEventListener('storage', handleStorageChange);
    window.addEventListener('localStorage-change', handleCustomStorageChange);

    return () => {
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener('localStorage-change', handleCustomStorageChange);
    };
  }, [key]);

  const setValue = useCallback(
    (value: T | ((val: T) => T)) => {
      try {
        // Always base functional updates on the latest ref so rapid toggles
        // (e.g. multi-select model picks) cannot clobber each other.
        const nextValue = value instanceof Function ? value(valueRef.current) : value;
        valueRef.current = nextValue;
        lastWrittenRef.current = nextValue;
        setStoredValue(nextValue);
        persistValue(key, nextValue);
      } catch (error) {
        console.warn(`Error saving to localStorage key "${key}":`, error);
      }
    },
    [key],
  );

  return [storedValue, setValue];
}
