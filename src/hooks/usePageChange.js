import { useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

// What the screen does when the page changes. A new page opens at its top, with the focus on its content.
// Back and forward return to where the page was left. The browser would do that by itself, but while the page
// being left is still shown: when that one is shorter, the place is lost.
export default function usePageChange(mainRef) {
  const { key } = useLocation(); // one for each entry of the browser history
  const navigationType = useNavigationType();
  const positions = useRef({}); // by key

  useLayoutEffect(() => {
    window.history.scrollRestoration = 'manual';
    if (navigationType === 'POP') {
      window.scrollTo(0, positions.current[key] ?? 0);
    } else {
      window.scrollTo(0, 0);
      mainRef.current.focus({ preventScroll: true });
    }
    const remember = () => { positions.current[key] = window.scrollY; };
    window.addEventListener('scroll', remember, { passive: true });
    return () => window.removeEventListener('scroll', remember);
  }, [key, navigationType, mainRef]);
}
