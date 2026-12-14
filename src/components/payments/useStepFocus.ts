'use client';

import { useEffect, useRef } from 'react';

/**
 * Brings a checkout step into view and moves focus to its heading whenever the
 * step changes. Swapping the step keeps the old scroll position otherwise, so
 * on a phone the new step opens mid-page and focus stays on a removed button.
 * The heading needs tabIndex={-1}. Nothing happens on the first render.
 */
export function useStepFocus<T extends HTMLElement>(step: string) {
	const ref = useRef<T>(null);
	const previous = useRef(step);

	useEffect(() => {
		if (previous.current === step) return;
		previous.current = step;
		const heading = ref.current;
		if (!heading) return;
		const reduceMotion = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		heading.scrollIntoView?.({ block: 'start', behavior: reduceMotion ? 'auto' : 'smooth' });
		heading.focus({ preventScroll: true });
	}, [step]);

	return ref;
}
