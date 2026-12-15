// Status gerak global: mengikuti prefers-reduced-motion + tombol "Jeda gerak".
const root = document.documentElement;
const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
const listeners = new Set();

export const motion = {
  reduced: mq.matches,
  enabled: !mq.matches,
  set(v) {
    this.enabled = !!v;
    root.classList.toggle('motion-on', this.enabled);
    listeners.forEach((fn) => fn(this.enabled));
  },
  on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
};

root.classList.toggle('motion-on', motion.enabled);
if (motion.reduced) root.classList.add('reduced');

export function initMotionToggle() {
  const btns = document.querySelectorAll('[data-motion-toggle]');
  const sync = () => btns.forEach((b) => {
    b.setAttribute('aria-pressed', String(!motion.enabled));
    b.setAttribute('aria-label', motion.enabled ? 'Jeda gerak animasi' : 'Lanjutkan gerak animasi');
    b.title = motion.enabled ? 'Jeda gerak' : 'Lanjutkan gerak';
  });
  btns.forEach((b) => b.addEventListener('click', () => motion.set(!motion.enabled)));
  motion.on(sync);
  sync();
}
