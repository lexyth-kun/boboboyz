// Showreel 9:16 click-to-play: <video> baru dibuat & dimuat setelah tombol putar ditekan.
export function initShowreel({ groove }) {
  const player = document.querySelector('[data-player]');
  if (!player) return;
  const btn = player.querySelector('[data-player-play]');
  let video = null;

  btn.addEventListener('click', () => {
    if (groove?.playing) groove.stop();
    if (!video) {
      video = document.createElement('video');
      video.src = player.dataset.src;
      video.poster = player.querySelector('.player__poster')?.getAttribute('src') || '';
      video.playsInline = true;
      video.controls = true;
      video.preload = 'auto';
      video.setAttribute('aria-label', 'Showreel DJ BoboBoyz 80proof.ultra');
      player.appendChild(video);
      video.addEventListener('play', () => { if (groove?.playing) groove.stop(); });
    }
    player.classList.add('is-playing');
    const p = video.play();
    if (p && p.catch) p.catch(() => { /* pengguna bisa menekan kontrol bawaan */ });
    video.focus({ preventScroll: true });
  });

  groove?.on((playing) => { if (playing && video && !video.paused) video.pause(); });
}
