import { Box } from '@mui/material';
import type { SxProps, Theme } from '@mui/material';
import { useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

interface FillHeightBoxProps {
  children: ReactNode;
  /** Height floor (px) when the viewport leaves less room. */
  minHeight?: number;
  sx?: SxProps<Theme>;
}

function px(value: string): number {
  return Number.parseFloat(value) || 0;
}

function isLaidOut(element: Element): boolean {
  if (element.getClientRects().length === 0) return false;
  const { position } = window.getComputedStyle(element);
  return position !== 'absolute' && position !== 'fixed';
}

/**
 * Height of the page content rendered below `box`, independent of the box's own height: for each
 * ancestor up to <body>, its padding-bottom + border-bottom plus whatever its following in-flow
 * siblings add below the current branch (margins and gaps included). Empty space created by
 * ancestor min-heights is not counted, so the result does not feed back on the box height.
 */
function measureContentBelow(box: HTMLElement): number {
  let below = 0;
  for (let node: HTMLElement = box; node !== document.body && node.parentElement; node = node.parentElement) {
    const parent = node.parentElement;
    const nodeStyle = window.getComputedStyle(node);
    const nodeBottom = node.getBoundingClientRect().bottom;
    let siblingsBelow = px(nodeStyle.marginBottom);
    for (let sibling = node.nextElementSibling; sibling; sibling = sibling.nextElementSibling) {
      if (!isLaidOut(sibling)) continue;
      const extent = sibling.getBoundingClientRect().bottom + px(window.getComputedStyle(sibling).marginBottom) - nodeBottom;
      siblingsBelow = Math.max(siblingsBelow, extent);
    }
    const parentStyle = window.getComputedStyle(parent);
    below += siblingsBelow + px(parentStyle.paddingBottom) + px(parentStyle.borderBottomWidth);
  }
  return below + px(window.getComputedStyle(document.body).marginBottom);
}

/**
 * Gives its content the viewport height left below its own position, so that a grid placed last on
 * a globally scrolling page (admin and public layouts) fills the screen without a page scrollbar.
 * Recomputed on window resize and whenever an ancestor changes size (tab shown, content above or
 * below appearing...).
 */
export function FillHeightBox({ children, minHeight = 260, sx }: FillHeightBoxProps) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const [height, setHeight] = useState(minHeight);

  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!box) return undefined;

    const updateHeight = () => {
      // Hidden (e.g. inactive tab): keep the last height until it is shown again.
      if (box.getClientRects().length === 0) return;
      const documentTop = box.getBoundingClientRect().top + window.scrollY;
      const available = Math.floor(document.documentElement.clientHeight - documentTop - Math.ceil(measureContentBelow(box)));
      const next = Math.max(minHeight, available);
      setHeight((previous) => (previous === next ? previous : next));
    };

    let frameId = 0;
    const scheduleUpdate = () => {
      window.cancelAnimationFrame(frameId);
      frameId = window.requestAnimationFrame(updateHeight);
    };

    updateHeight();
    window.addEventListener('resize', scheduleUpdate);
    // Ancestors resize when content around the box changes or a hidden tab is shown.
    const observer = new ResizeObserver(scheduleUpdate);
    for (let element = box.parentElement; element; element = element.parentElement) {
      observer.observe(element);
      if (element === document.body) break;
    }

    return () => {
      window.cancelAnimationFrame(frameId);
      window.removeEventListener('resize', scheduleUpdate);
      observer.disconnect();
    };
  }, [minHeight]);

  return <Box ref={boxRef} sx={[{ height }, ...(Array.isArray(sx) ? sx : sx ? [sx] : [])]}>{children}</Box>;
}
