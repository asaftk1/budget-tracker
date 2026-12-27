import { useEffect } from 'react';

// Names the browser tab, and the entry in the browser history, after the page.
export default function usePageTitle(name) {
  useEffect(() => { document.title = `${name} · מעקב תקציב`; }, [name]);
}
