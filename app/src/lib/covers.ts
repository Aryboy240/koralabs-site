/** Fetches cover art only once its section is near the screen: puts each [data-cover]'s CSS onto the element. */
export function lazyCovers(section: HTMLElement) {
  const io = new IntersectionObserver(
    (entries) => {
      if (!entries.some((en) => en.isIntersecting)) return;
      io.disconnect();
      section.querySelectorAll<HTMLElement>('[data-cover]').forEach((el) => {
        el.style.cssText += `;${el.dataset.cover}`;
        delete el.dataset.cover;
      });
    },
    { rootMargin: '700px 0px' },
  );
  io.observe(section);
}
