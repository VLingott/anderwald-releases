const LOCKED_MS = 1300;
const PAUSE_MS = 120;
const NOTCH_PX = 50;

export function steps(main: HTMLElement) {
  const scenes = [...main.querySelectorAll<HTMLElement>(".scenes > *")];
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  let free = 0;
  let lastTime = -Infinity;
  let lastPush = 0;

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

      const places = scenes
        .filter((scene) => getComputedStyle(scene).scrollSnapAlign === "start")
        .map((scene) => scene.getBoundingClientRect().top + scrollY);
      const goal =
        event.deltaY > 0 ? places.find((y) => y > scrollY + 2) : places.findLast((y) => y < scrollY - 2);
      if (goal === undefined) return;
      free = now + LOCKED_MS;
      scrollTo({ top: goal, behavior: calm.matches || "painted" in main.dataset ? "instant" : "smooth" });
    },
    { passive: false },
  );
}
