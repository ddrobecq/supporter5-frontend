import { useEffect, useRef, useState, type RefObject } from 'react';

const TOP_ACTIONS_MARGIN_PX = 24;

export interface CompactToolbarResult {
  topToolbarRef: RefObject<HTMLDivElement | null>;
  topBrandRef: RefObject<HTMLDivElement | null>;
  topActionsMeasureRef: RefObject<HTMLDivElement | null>;
  navButtonsRowRef: RefObject<HTMLDivElement | null>;
  navButtonsMeasureRef: RefObject<HTMLDivElement | null>;
  compactNavButtons: boolean;
  compactTopActions: boolean;
}

/**
 * Mesure la barre d'outils pour basculer en mode compact (icones seules).
 * Chaque rangee est comparee a une copie cachee (nowrap) de ses boutons avec libelles.
 */
export function useCompactToolbar(): CompactToolbarResult {
  const topToolbarRef = useRef<HTMLDivElement | null>(null);
  const topBrandRef = useRef<HTMLDivElement | null>(null);
  const topActionsMeasureRef = useRef<HTMLDivElement | null>(null);
  const navButtonsRowRef = useRef<HTMLDivElement | null>(null);
  const navButtonsMeasureRef = useRef<HTMLDivElement | null>(null);
  const [compactNavButtons, setCompactNavButtons] = useState(false);
  const [compactTopActions, setCompactTopActions] = useState(false);

  useEffect(() => {
    const row = navButtonsRowRef.current;
    const navMeasure = navButtonsMeasureRef.current;
    if (!row || !navMeasure) return;

    const updateCompactState = () => {
      setCompactNavButtons(row.clientWidth < navMeasure.getBoundingClientRect().width);
    };

    updateCompactState();
    const observer = new ResizeObserver(updateCompactState);
    observer.observe(row);
    observer.observe(navMeasure);

    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const toolbar = topToolbarRef.current;
    const brand = topBrandRef.current;
    const actionsMeasure = topActionsMeasureRef.current;
    if (!toolbar || !brand || !actionsMeasure) return;

    const updateCompactState = () => {
      const availableWidth = Math.max(0, toolbar.clientWidth - brand.clientWidth - TOP_ACTIONS_MARGIN_PX);
      const requiredWidth = actionsMeasure.scrollWidth;
      setCompactTopActions(availableWidth < requiredWidth);
    };

    updateCompactState();
    const observer = new ResizeObserver(updateCompactState);
    observer.observe(toolbar);
    observer.observe(brand);
    observer.observe(actionsMeasure);

    return () => observer.disconnect();
  }, []);

  return {
    topToolbarRef,
    topBrandRef,
    topActionsMeasureRef,
    navButtonsRowRef,
    navButtonsMeasureRef,
    compactNavButtons,
    compactTopActions,
  };
}
