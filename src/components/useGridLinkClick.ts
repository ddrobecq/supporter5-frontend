import { useEffect, useRef } from 'react';
import type { KeyboardEvent, MouseEvent } from 'react';

// Delay before a mouse click opens the link, so that a double-click (which opens the match
// through the grid row) can cancel it.
const SINGLE_CLICK_DELAY_MS = 250;

/**
 * Click and keyboard handlers of a link rendered in a grid cell. The click never reaches the row
 * (no selection / editing). When `delayed`, a single click opens after a short delay and a second
 * click (double-click) cancels it, the native dblclick event still bubbling to the grid row.
 */
export function useGridLinkClick(onOpen: (() => void) | undefined, delayed = true) {
  const clickTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearClickTimer = () => {
    if (clickTimerRef.current !== null) {
      clearTimeout(clickTimerRef.current);
      clickTimerRef.current = null;
    }
  };
  useEffect(() => clearClickTimer, []);

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onOpen?.();
    }
  };

  const handleClick = (event: MouseEvent<HTMLElement>) => {
    event.stopPropagation();
    clearClickTimer();
    if (event.detail >= 2) {
      return;
    }
    if (!delayed) {
      onOpen?.();
      return;
    }
    clickTimerRef.current = setTimeout(() => {
      clickTimerRef.current = null;
      onOpen?.();
    }, SINGLE_CLICK_DELAY_MS);
  };

  return { handleClick, handleKeyDown };
}
