// Ambient snowfall in the top band of the sky. Decorative only (the .sky layer is aria-hidden).
// Skipped under prefers-reduced-motion; CSS also hides flakes there.
const sky = document.querySelector('.sky');
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

export function snow(count = 42) {
  if (!sky || still) return;
  const rand = (a, b) => a + Math.random() * (b - a);
  for (let i = 0; i < count; i++) {
    const f = document.createElement('i');
    f.className = 'flake';
    const size = rand(2, 5.5);
    f.style.cssText = [
      `--left:${rand(0, 100).toFixed(2)}%`,
      `--s:${size.toFixed(1)}px`,
      `--d:${rand(7, 14).toFixed(1)}s`,
      `--delay:${(-rand(0, 14)).toFixed(1)}s`,
      `--x:${rand(-40, 40).toFixed(0)}px`,
      `--fall:${rand(26, 42).toFixed(0)}vh`,
      `--o:${(0.45 + size / 10).toFixed(2)}`,
    ].join(';');
    sky.append(f);
  }
}

snow();
