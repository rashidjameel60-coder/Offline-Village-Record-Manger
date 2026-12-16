import { useEffect, useState } from 'react';

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}

export interface StorageHealth {
  persisted: boolean;
  usedMB: number;
  quotaMB: number;
}

export async function requestAndCheckStoragePersistence(): Promise<StorageHealth> {
  let persisted = false;
  let usedMB = 0;
  let quotaMB = 0;

  if (typeof navigator !== 'undefined' && navigator.storage) {
    try {
      persisted = await navigator.storage.persisted();
      if (!persisted && typeof navigator.storage.persist === 'function') {
        persisted = await navigator.storage.persist();
      }
    } catch {
      // ignore permission/storage errors
    }

    try {
      if (typeof navigator.storage.estimate === 'function') {
        const est = await navigator.storage.estimate();
        usedMB = Math.round(((est.usage || 0) / (1024 * 1024)) * 10) / 10;
        quotaMB = Math.round(((est.quota || 0) / (1024 * 1024)) * 10) / 10;
      }
    } catch {
      // ignore
    }
  }

  return { persisted, usedMB, quotaMB };
}
