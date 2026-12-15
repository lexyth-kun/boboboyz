// Lightbox galeri berbasis <dialog> (Esc menutup, panah kiri/kanan berpindah).
export function initGallery({ lenis } = {}) {
  const dlg = document.querySelector('[data-lightbox]');
  const items = [...document.querySelectorAll('[data-gallery] button[data-full]')];
  if (!dlg || !items.length || typeof dlg.showModal !== 'function') return;
  // <img> baru dibuat saat lightbox dibuka pertama kali (tidak ada <img> tanpa src di DOM)
  let img = null;
  const ensureImg = () => {
    if (!img) {
      img = document.createElement('img');
      img.decoding = 'async';
      dlg.querySelector('[data-lightbox-fig]').prepend(img);
    }
    return img;
  };
  const cap = dlg.querySelector('[data-lightbox-cap]');
  let idx = 0;
  let opener = null;

  const show = (i) => {
    idx = (i + items.length) % items.length;
    const b = items[idx];
    const thumb = b.querySelector('img');
    const im = ensureImg();
    im.src = b.dataset.full;
    im.alt = thumb?.alt || '';
    cap.textContent = b.dataset.caption || '';
  };

  items.forEach((b, i) => b.addEventListener('click', () => {
    opener = b;
    show(i);
    dlg.showModal();
    lenis?.stop();
  }));
  dlg.querySelector('[data-lightbox-close]').addEventListener('click', () => dlg.close());
  dlg.querySelector('[data-lightbox-prev]').addEventListener('click', () => show(idx - 1));
  dlg.querySelector('[data-lightbox-next]').addEventListener('click', () => show(idx + 1));
  dlg.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') show(idx - 1);
    if (e.key === 'ArrowRight') show(idx + 1);
  });
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('close', () => { lenis?.start(); opener?.focus({ preventScroll: true }); });
}
