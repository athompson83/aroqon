import { useEffect, useRef } from "react";

// The 28-day charts can be wider than the phone. Align to the newest dates
// on period changes only. Leave the reader's position alone during refresh.
export function useLatestDay(end: string, count: number) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (element) element.scrollLeft = element.scrollWidth - element.clientWidth;
  }, [end, count]);
  return ref;
}
