import { type RefObject, useEffect, useState } from "react";

/** The size of an element, kept up to date. Zero until it is on screen. */
export function useSize(ref: RefObject<Element | null>): { width: number; height: number } {
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const read = () => {
      const { width, height } = element.getBoundingClientRect();
      const box = element instanceof HTMLElement ? { width: element.offsetWidth, height: element.offsetHeight } : { width, height };
      setSize((old) => (Math.abs(old.width - box.width) < 0.5 && Math.abs(old.height - box.height) < 0.5 ? old : box));
    };
    read();
    const watcher = new ResizeObserver(read);
    watcher.observe(element);
    return () => watcher.disconnect();
  }, [ref]);
  return size;
}
