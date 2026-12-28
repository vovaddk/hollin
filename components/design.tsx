'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { priceLines, total, type Build, type PriceLine } from '@/lib/build';
import { buildFrame, clampRider, typicalArm, typicalInseam, type Frame, type Rider } from '@/lib/geometry';
import { DEFAULT_DESIGN, fromQuery, measuredIn, toQuery, type Design, type Measured } from '@/lib/share';

interface DesignContext {
  rider: Rider;
  build: Build;
  frame: Frame;
  price: { lines: PriceLine[]; total: number };
  setRider: (change: Partial<Rider>) => void;
  setBuild: (change: Partial<Build>) => void;
  link: () => string;
}

const Context = createContext<DesignContext | null>(null);

export function DesignProvider({ children }: { children: ReactNode }) {
  // The measurements as entered. Limits depend on the height, so they apply when
  // the design is read: a height moved away and back keeps the rider's own leg.
  const [entered, setEntered] = useState<Design & { measured: Measured }>({
    ...DEFAULT_DESIGN,
    measured: { inseam: false, arm: false },
  });
  const touched = useRef(false);

  const rider = useMemo(() => clampRider(entered.rider), [entered.rider]);
  const frame = useMemo(() => buildFrame(rider), [rider]);
  const { build, measured } = entered;
  const query = toQuery({ rider, build }, measured);

  useEffect(() => {
    if (location.search.length > 1)
      setEntered({ ...fromQuery(location.search), measured: measuredIn(location.search) });
  }, []);

  useEffect(() => {
    if (!touched.current) return;
    // Browsers limit how often the address may change, so wait for a pause.
    const timer = setTimeout(() => history.replaceState(null, '', `?${query}${location.hash}`), 300);
    return () => clearTimeout(timer);
  }, [query]);

  const setRider = useCallback((change: Partial<Rider>) => {
    touched.current = true;
    setEntered((current) => {
      const next = { ...current.rider, ...change };
      const known = {
        inseam: current.measured.inseam || change.inseam !== undefined,
        arm: current.measured.arm || change.arm !== undefined,
      };
      // Until the rider measures them, leg and arm follow the height.
      if (!known.inseam) next.inseam = typicalInseam(next.height);
      if (!known.arm) next.arm = typicalArm(next.height);
      return { ...current, rider: next, measured: known };
    });
  }, []);

  const setBuild = useCallback((change: Partial<Build>) => {
    touched.current = true;
    setEntered((current) => ({ ...current, build: { ...current.build, ...change } }));
  }, []);

  const value = useMemo(() => {
    const lines = priceLines(rider, frame, build);
    return {
      rider,
      build,
      frame,
      price: { lines, total: total(lines) },
      setRider,
      setBuild,
      link: () => `${location.origin}${location.pathname}?${query}`,
    };
  }, [rider, build, frame, query, setRider, setBuild]);

  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useDesign() {
  const value = useContext(Context);
  if (!value) throw new Error('useDesign must be used inside DesignProvider');
  return value;
}
