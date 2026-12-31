import { useEffect, type RefObject } from 'react';
import './Reveal.css';

// Observe the content inside long sections so their padding and sticky tracks
// don't consume the whole fade before the reader reaches the first line.
const targets = [
  '.ap-local ul', '.ap-intro', '.ap-facts', '.ap-f-grid > article',
  '.ap-slides > *', '.ap-visit-graphic', '.ap-visit-steps', '.ap-results',
  '.ap-customize h2', '.ap-invite', '.ap-price-filters', '.ap-plan-list',
  '.ap-industries-track', '.ap-reward-pair', '.ap-answers',
  '.ap-photo-strip img', '#landing-contacto',
].join(', ');

export function useSectionReveal(ref: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const root = ref.current;
    if (!root || !window.IntersectionObserver) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const state = new WeakMap<Element, 'outside' | 'seen'>();
    const observer = new IntersectionObserver(entries => {
      for (const { target, isIntersecting } of entries) {
        if (!root.contains(target) || state.get(target) === 'seen') continue;
        if (!isIntersecting) {
          state.set(target, 'outside');
          continue;
        }
        observer.unobserve(target);
        // A restored scroll position, direct link or new filter can start in view.
        const entering = state.get(target) === 'outside';
        state.set(target, 'seen');
        if (!entering || reduced.matches || target.matches(':focus-within, :target') || target.closest('section:target')) continue;
        target.classList.add('ap-revealing');
      }
    });

    const observe = (node: Element) => {
      if (state.get(node) !== 'seen') observer.observe(node);
    };
    root.querySelectorAll(targets).forEach(observe);
    const changes = new MutationObserver(records => {
      for (const record of records) {
        for (const node of record.removedNodes) {
          if (!(node instanceof HTMLElement)) continue;
          observer.unobserve(node);
          node.querySelectorAll(targets).forEach(child => observer.unobserve(child));
        }
        for (const node of record.addedNodes) {
          if (!(node instanceof HTMLElement) || !root.contains(node)) continue;
          if (node.matches(targets)) observe(node);
          node.querySelectorAll(targets).forEach(observe);
        }
      }
    });
    changes.observe(root, { childList: true, subtree: true });

    const finish = (event: AnimationEvent) => {
      if (event.animationName === 'ap-section-in' && event.target instanceof HTMLElement) {
        event.target.classList.remove('ap-revealing');
      }
    };
    root.addEventListener('animationend', finish);
    root.addEventListener('animationcancel', finish);
    return () => {
      changes.disconnect();
      observer.disconnect();
      root.removeEventListener('animationend', finish);
      root.removeEventListener('animationcancel', finish);
      root.querySelectorAll('.ap-revealing').forEach(node => node.classList.remove('ap-revealing'));
    };
  }, [ref]);
}
