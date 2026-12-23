import "./static-api";
const backToTop = document.querySelector<HTMLButtonElement>("[data-post-back-to-top]");
const scrollBottom = document.querySelector<HTMLButtonElement>("[data-post-scroll-bottom]");

const prefersReducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

if (backToTop) {
  const updateVisibility = () => {
    backToTop.disabled = window.scrollY <= 320;
  };

  backToTop.addEventListener("click", () => {
    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  });
  window.addEventListener("scroll", updateVisibility, { passive: true });
  updateVisibility();
}

if (scrollBottom) {
  const target = () =>
    document.querySelector<HTMLElement>("#comments") ??
    document.querySelector<HTMLElement>("footer") ??
    document.body;

  const isAtBottom = () =>
    window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 200;

  const updateVisibility = () => {
    scrollBottom.disabled = isAtBottom();
  };

  scrollBottom.addEventListener("click", () => {
    const node = target();
    if (node === document.body) {
      window.scrollTo({
        top: document.documentElement.scrollHeight,
        behavior: prefersReducedMotion() ? "auto" : "smooth",
      });
      return;
    }

    const top = window.scrollY + node.getBoundingClientRect().top - 24;
    window.scrollTo({ top, behavior: prefersReducedMotion() ? "auto" : "smooth" });
  });

  window.addEventListener("scroll", updateVisibility, { passive: true });
  window.addEventListener("resize", updateVisibility, { passive: true });
  updateVisibility();
}