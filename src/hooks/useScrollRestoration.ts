import { useLayoutEffect } from "react";

export const saveScrollPosition = (destination: string | null = window.history.state?.returnHref) => {
  const active = document.activeElement;
  const returnHref = destination && active?.matches("#catalog-results a:focus-visible")
    && active.getAttribute("href") === destination ? destination : null;
  window.history.replaceState({ ...window.history.state, scrollY: window.scrollY, returnHref }, "");
};

const restoreCatalogFocus = (href: string) => {
  if (document.activeElement !== document.body) return;
  const card = document.querySelector<HTMLAnchorElement>(`#catalog-results a[href="${CSS.escape(href)}"]`);
  if (!card) return;
  const { top, bottom } = card.getBoundingClientRect();
  card.focus({ preventScroll: bottom > 0 && top < window.innerHeight });
};

export const useScrollRestoration = (navigationKey: number) => {
  useLayoutEffect(() => {
    const previousMode = window.history.scrollRestoration;
    window.history.scrollRestoration = "manual";
    const position = Math.max(0, Number(window.history.state?.scrollY) || 0);
    const returnHref = window.history.state?.returnHref;
    let restored = false;
    const restore = () => {
      if (restored) return;
      if ((position > 0 || returnHref) && document.querySelector('[aria-busy="true"]')) return;
      if (!returnHref && document.documentElement.scrollHeight - window.innerHeight < position) return;
      window.scrollTo({ top: position, behavior: "instant" });
      if (returnHref) restoreCatalogFocus(returnHref);
      restored = true;
    };
    const stopObserving = observeScrollTarget(restore);
    const capture = () => {
      if (restored) saveScrollPosition();
    };
    const cancelRestore = () => {
      restored = true;
    };
    window.addEventListener("scroll", capture, { passive: true });
    window.addEventListener("wheel", cancelRestore, { passive: true });
    window.addEventListener("touchstart", cancelRestore, { passive: true });
    return () => {
      stopObserving();
      window.removeEventListener("scroll", capture);
      window.removeEventListener("wheel", cancelRestore);
      window.removeEventListener("touchstart", cancelRestore);
      window.history.scrollRestoration = previousMode;
    };
  }, [navigationKey]);
};

const observeScrollTarget = (restore: () => void) => {
  const resize = new ResizeObserver(restore);
  const mutation = new MutationObserver(restore);
  resize.observe(document.body);
  mutation.observe(document.body, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["aria-busy"],
  });
  const frame = requestAnimationFrame(restore);
  return () => {
    cancelAnimationFrame(frame);
    resize.disconnect();
    mutation.disconnect();
  };
};
