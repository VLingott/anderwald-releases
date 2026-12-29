const LOCKED_MS = 1300;
const PAUSE_MS = 120;
const NOTCH_PX = 50;

export function steps(main: HTMLElement) {
  const scenes = [...main.querySelectorAll<HTMLElement>(".scenes > *")];
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  let free = 0;
  let lastTime = -Infinity;
  let lastPush = 0;

  const move = (direction: number) => {
    const places = scenes
      .filter((scene) => getComputedStyle(scene).scrollSnapAlign === "start")
      .map((scene) => scene.getBoundingClientRect().top + scrollY);
    const current = places.reduce((best, y, i) =>
      Math.abs(y - scrollY) < Math.abs(places[best] - scrollY) ? i : best, 0);
    const target = current + direction;
    const wrapped = target < 0 || target >= places.length;
    main.dataset.direction = String(direction);
    scrollTo({
      top: places[(target + places.length) % places.length],
      behavior: wrapped || calm.matches || "painted" in main.dataset ? "instant" : "smooth",
    });
  };

  addEventListener(
    "wheel",
    (event) => {
      if (event.ctrlKey || event.shiftKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
      event.preventDefault();
      const now = performance.now();
      const push = Math.abs(event.deltaY);
      const fresh = now - lastTime > PAUSE_MS || push > lastPush * 1.5 || (push >= NOTCH_PX && push >= lastPush);
      lastTime = now;
      lastPush = push;
      if (!push || !fresh || now < free) return;
      free = now + LOCKED_MS;
      move(Math.sign(event.deltaY));
    },
    { passive: false },
  );

  addEventListener("keydown", (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented) return;
    if (event.target instanceof HTMLElement && event.target.closest("input,textarea,select,button,[contenteditable]")) return;
    const forward = ["ArrowDown", "PageDown", " "].includes(event.key);
    if (!forward && !["ArrowUp", "PageUp"].includes(event.key)) return;
    event.preventDefault();
    if (!event.repeat) move(forward && !(event.key === " " && event.shiftKey) ? 1 : -1);
  });

  let start: Touch | undefined;
  addEventListener("touchstart", (event) => {
    start = event.touches.length === 1 ? event.touches[0] : undefined;
  }, { passive: true });
  addEventListener("touchend", (event) => {
    if (!start || event.touches.length) return;
    const end = event.changedTouches[0];
    const dy = start.clientY - end.clientY;
    if (Math.abs(dy) > Math.max(36, Math.abs(start.clientX - end.clientX))) move(Math.sign(dy));
    start = undefined;
  }, { passive: true });
}
