'use client';

import * as React from 'react';

export function isKeyboardOpenFromViewport(
  windowHeight: number,
  visualViewportHeight: number,
  thresholdPx = 150
): boolean {
  if (windowHeight <= 0 || visualViewportHeight <= 0) return false;
  return windowHeight - visualViewportHeight > thresholdPx;
}

export function useKeyboardOpen(thresholdPx = 150): boolean {
  const [open, setOpen] = React.useState(false);

  React.useEffect(() => {
    if (typeof window === 'undefined' || !window.visualViewport) return;
    const vv = window.visualViewport;
    const update = () => {
      setOpen(isKeyboardOpenFromViewport(window.innerHeight, vv.height, thresholdPx));
    };
    update();
    vv.addEventListener('resize', update);
    return () => vv.removeEventListener('resize', update);
  }, [thresholdPx]);

  return open;
}
