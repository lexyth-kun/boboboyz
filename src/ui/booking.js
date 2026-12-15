import { waLink } from '../config.js';
import { enhanceSelect } from './select.js';

const fmtDate = (v) => {
  if (!v) return '';
  const [y, m, d] = v.split('-').map(Number);
  try {
    return new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(y, m - 1, d));
  } catch {
    return v;
  }
};

export function buildMessage({ tanggal, venue, kota, jenis, nama, catatan }) {
  const lines = [
    'Halo BoboBoyz, saya mau booking DJ Valent & DJ G-Blo.',
    '',
    `Tanggal: ${fmtDate(tanggal) || '…'}`,
    `Venue/Club: ${venue || '…'}`,
    `Kota: ${kota || '…'}`,
    `Jenis acara: ${jenis || '…'}`,
  ];
  if (nama) lines.push(`Nama/Instansi: ${nama}`);
  if (catatan) lines.push(`Catatan: ${catatan}`);
  lines.push('', 'Mohon info ketersediaan tanggal dan rate-nya. Terima kasih.');
  return lines.join('\n');
}

export function initBooking({ scrollTo } = {}) {
  const form = document.querySelector('[data-booking]');
  if (!form) return;
  const preview = form.querySelector('[data-preview]');
  const direct = form.querySelector('[data-wa-direct]');
  const f = {
    tanggal: form.querySelector('#f-date'),
    jenis: form.querySelector('#f-type'),
    venue: form.querySelector('#f-venue'),
    kota: form.querySelector('#f-city'),
    nama: form.querySelector('#f-name'),
    catatan: form.querySelector('#f-note'),
  };
  // Dropdown kustom membungkus <select> asli; setter `.value` di-override sehingga prefill
  // dari kartu acara ([data-event]) langsung memperbarui label tombol.
  enhanceSelect(f.jenis, { theme: 'club' });
  const today = new Date();
  const iso = (dt) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  f.tanggal.min = iso(today);

  const values = () => Object.fromEntries(Object.entries(f).map(([k, el]) => [k, el.value.trim()]));
  const update = () => {
    const msg = buildMessage(values());
    preview.textContent = msg;
    direct.href = waLink(msg);
  };

  const errors = {
    tanggal: 'Pilih tanggal acara.',
    jenis: 'Pilih jenis acara.',
    venue: 'Tulis nama venue atau club.',
    kota: 'Tulis kota acara.',
  };
  const setErr = (key, msg) => {
    const el = f[key];
    const err = form.querySelector(`#${el.getAttribute('aria-describedby')}`);
    if (msg) { el.setAttribute('aria-invalid', 'true'); err.textContent = msg; }
    else { el.removeAttribute('aria-invalid'); if (err) err.textContent = ''; }
  };
  const validate = () => {
    let first = null;
    Object.keys(errors).forEach((k) => {
      let bad = !f[k].value.trim();
      if (k === 'tanggal' && !bad && f.tanggal.value < f.tanggal.min) { bad = true; setErr(k, 'Tanggal sudah lewat, pilih tanggal mendatang.'); if (!first) first = f[k]; return; }
      setErr(k, bad ? errors[k] : '');
      if (bad && !first) first = f[k];
    });
    return first;
  };

  form.addEventListener('input', (e) => {
    update();
    const key = Object.keys(f).find((k) => f[k] === e.target);
    if (key && errors[key] && f[key].value.trim()) setErr(key, '');
  });
  form.addEventListener('change', update);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const bad = validate();
    if (bad) { bad.focus(); return; }
    const url = waLink(buildMessage(values()));
    const win = window.open(url, '_blank', 'noopener');
    if (!win) window.location.href = url;
  });

  // Kartu "Jenis acara" → isi form & gulir ke booking
  document.querySelectorAll('[data-event]').forEach((btn) => {
    btn.addEventListener('click', () => {
      f.jenis.value = btn.dataset.event;
      setErr('jenis', '');
      update();
      if (scrollTo) scrollTo('#booking', () => f.tanggal.focus({ preventScroll: true }));
      else { document.querySelector('#booking').scrollIntoView(); f.tanggal.focus({ preventScroll: true }); }
    });
  });

  update();
}
