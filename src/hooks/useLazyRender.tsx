import { useState, useEffect, useRef, useCallback } from 'react';

/**
 * Hook for lazy rendering components using IntersectionObserver.
 * Returns a ref to attach to the container and a boolean indicating visibility.
 * Once visible, the component stays rendered (no unmount on scroll away) to avoid flicker.
 */
export function useLazyRender(options?: IntersectionObserverInit) {
  const [isVisible, setIsVisible] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element || isVisible) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '200px', ...options }
    );

    observer.observe(element);
    return () => observer.disconnect();
  }, [isVisible, options]);

  return { ref, isVisible };
}
