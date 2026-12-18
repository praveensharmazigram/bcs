// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
import { useEffect, useState } from 'react';

/** Tiny hash router: works on any static web host and inside Capacitor without server rewrites. */
export function useRoute(): string[] {
  const read = () => (location.hash.replace(/^#\/?/, '') || 'home').split('/').map(decodeURIComponent);
  const [r, setR] = useState(read);
  useEffect(() => {
    const on = () => setR(read());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return r;
}

export function go(path: string) {
  location.hash = '#/' + path;
}
