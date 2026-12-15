// Dropdown kustom yang MEMBUNGKUS <select> asli (bukan menggantinya).
// <select> tetap ada di DOM (hanya disembunyikan secara visual) sehingga FormData,
// atribut required, aria-invalid, dan event input/change tetap sinkron 100%.
// Pola ARIA: tombol aria-haspopup="listbox" + role="listbox" / role="option"
// (opsional role="group" untuk <optgroup>), fokus pindah ke listbox dengan aria-activedescendant.

let uid = 0;
let current = null; // instance yang sedang terbuka

const CHEVRON =
  '<svg class="cs__chev" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m6.5 9.5 5.5 5.5 5.5-5.5"/></svg>';
const CHECK =
  '<svg class="cs__check" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m5.5 12.5 4.2 4.2L18.5 7.5"/></svg>';

const proto = HTMLSelectElement.prototype;
const nativeValue = Object.getOwnPropertyDescriptor(proto, 'value');
const nativeIndex = Object.getOwnPropertyDescriptor(proto, 'selectedIndex');

export function enhanceSelect(select, { theme = '' } = {}) {
  if (!(select instanceof HTMLSelectElement)) return null;
  if (select._cs) return select._cs;

  const base = select.id || `cs${++uid}`;
  const root = document.createElement('div');
  root.className = `cs${theme ? ` cs--${theme}` : ''}`;
  select.before(root);
  root.append(select);
  select.classList.add('cs__native');
  select.tabIndex = -1;
  select.setAttribute('aria-hidden', 'true');

  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'cs__trigger';
  trigger.id = `${base}-cs-trigger`;
  trigger.setAttribute('aria-haspopup', 'listbox');
  trigger.setAttribute('aria-expanded', 'false');
  const valueEl = document.createElement('span');
  valueEl.className = 'cs__value';
  valueEl.id = `${base}-cs-value`;
  trigger.append(valueEl);
  trigger.insertAdjacentHTML('beforeend', CHEVRON);

  const list = document.createElement('div');
  list.className = 'cs__panel';
  list.id = `${base}-cs-list`;
  list.setAttribute('role', 'listbox');
  list.setAttribute('data-lenis-prevent', '');
  list.tabIndex = -1;
  list.hidden = true;
  trigger.setAttribute('aria-controls', list.id);
  root.append(trigger, list);

  // Nama aksesibel: teks label + nilai terpilih. Label pembungkus (<label><span>…</span><select>)
  // memakai elemen teksnya saja agar isi panel tidak ikut terbaca.
  const label = select.labels && select.labels[0];
  let nameEl = label || null;
  if (label && label.contains(root)) nameEl = [...label.children].find((c) => !c.contains(root)) || null;
  if (nameEl) {
    if (!nameEl.id) nameEl.id = `${base}-cs-label`;
    trigger.setAttribute('aria-labelledby', `${nameEl.id} ${valueEl.id}`);
    list.setAttribute('aria-labelledby', nameEl.id);
  }
  // Klik label tidak boleh memfokuskan <select> tersembunyi (iOS bisa membuka picker native).
  if (label) {
    label.addEventListener('click', (e) => {
      if (trigger.contains(e.target) || list.contains(e.target)) return;
      e.preventDefault();
      trigger.focus();
    });
  }
  // Fokus terprogram ke <select> (mis. validasi `firstBad.focus()`) dialihkan ke tombol.
  select.addEventListener('focus', () => trigger.focus());

  let items = [];
  let active = -1;

  const optionText = (o) => o.label || o.text;
  const build = () => {
    list.textContent = '';
    items = [];
    let n = 0;
    const add = (opt, parent) => {
      const el = document.createElement('div');
      el.className = 'cs__option';
      el.id = `${base}-cs-opt-${n++}`;
      el.setAttribute('role', 'option');
      el.dataset.index = String(opt.index);
      const text = document.createElement('span');
      text.className = 'cs__label';
      text.textContent = optionText(opt);
      el.append(text);
      el.insertAdjacentHTML('beforeend', CHECK);
      if (opt.value === '') el.classList.add('cs__option--empty');
      if (opt.disabled) el.setAttribute('aria-disabled', 'true');
      parent.append(el);
      items.push(el);
    };
    let g = 0;
    for (const child of select.children) {
      if (child.tagName === 'OPTGROUP') {
        const group = document.createElement('div');
        group.className = 'cs__group';
        group.setAttribute('role', 'group');
        const head = document.createElement('div');
        head.className = 'cs__group-label';
        head.id = `${base}-cs-grp-${g++}`;
        head.setAttribute('role', 'presentation');
        head.textContent = child.label;
        group.setAttribute('aria-labelledby', head.id);
        group.append(head);
        for (const opt of child.children) if (opt.tagName === 'OPTION') add(opt, group);
        list.append(group);
      } else if (child.tagName === 'OPTION') add(child, list);
    }
    sync();
  };

  const sync = () => {
    const idx = nativeIndex.get.call(select);
    const opt = select.options[idx];
    valueEl.textContent = opt ? optionText(opt) : '';
    root.classList.toggle('is-empty', !opt || opt.value === '');
    for (const el of items) el.setAttribute('aria-selected', String(Number(el.dataset.index) === idx));
  };

  const mirror = () => {
    const inv = select.getAttribute('aria-invalid');
    if (inv) trigger.setAttribute('aria-invalid', inv);
    else trigger.removeAttribute('aria-invalid');
    const desc = select.getAttribute('aria-describedby');
    if (desc) trigger.setAttribute('aria-describedby', desc);
    else trigger.removeAttribute('aria-describedby');
    trigger.disabled = select.disabled;
    root.classList.toggle('is-invalid', inv === 'true');
  };

  // Nilai yang di-set lewat JS (mis. `select.value = 'X'`) ikut memperbarui label tombol.
  Object.defineProperty(select, 'value', {
    configurable: true,
    get() { return nativeValue.get.call(this); },
    set(v) { nativeValue.set.call(this, v); sync(); },
  });
  Object.defineProperty(select, 'selectedIndex', {
    configurable: true,
    get() { return nativeIndex.get.call(this); },
    set(v) { nativeIndex.set.call(this, v); sync(); },
  });
  select.addEventListener('change', sync);
  select.addEventListener('input', sync);
  select.form?.addEventListener('reset', () => setTimeout(sync));

  new MutationObserver((records) => {
    if (records.some((r) => r.type !== 'attributes' || r.target !== select)) build();
    else mirror();
  }).observe(select, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ['aria-invalid', 'aria-describedby', 'disabled', 'label'],
  });

  const isOpen = () => !list.hidden;
  const enabled = (i) => items[i] && items[i].getAttribute('aria-disabled') !== 'true';
  const step = (from, dir) => {
    for (let i = from + dir; i >= 0 && i < items.length; i += dir) if (enabled(i)) return i;
    return from;
  };
  const first = () => step(-1, 1);
  const last = () => step(items.length, -1);
  const jump = (n) => {
    let i = active;
    for (let s = 0; s < Math.abs(n); s++) {
      const next = step(i, Math.sign(n));
      if (next === i) break;
      i = next;
    }
    return i;
  };
  const selectedPos = () => items.findIndex((el) => el.getAttribute('aria-selected') === 'true');

  const reveal = (el) => {
    const head = el.parentElement.classList.contains('cs__group') ? el.parentElement.firstElementChild : null;
    const pad = head ? head.offsetHeight : 0;
    const top = el.offsetTop;
    if (top - pad < list.scrollTop) list.scrollTop = Math.max(0, top - pad - 4);
    else if (top + el.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = top + el.offsetHeight - list.clientHeight + 4;
  };
  const setActive = (i, scroll = true) => {
    if (i < 0 || i >= items.length) return;
    if (items[active]) items[active].classList.remove('is-active');
    active = i;
    items[i].classList.add('is-active');
    list.setAttribute('aria-activedescendant', items[i].id);
    if (scroll) reveal(items[i]);
  };

  // Ruang aman atas = tinggi navbar fixed situs (CSS var --cs-safe-top), agar panel tidak masuk ke bawahnya.
  const place = () => {
    const r = trigger.getBoundingClientRect();
    const vh = window.innerHeight;
    const safeTop = parseFloat(getComputedStyle(root).getPropertyValue('--cs-safe-top')) || 12;
    const below = vh - r.bottom - 12;
    const above = r.top - safeTop;
    root.classList.remove('is-up');
    list.style.maxHeight = '';
    const cap = parseFloat(getComputedStyle(list).maxHeight) || 340;
    const want = Math.min(list.scrollHeight, cap);
    const up = below < want && above > below;
    root.classList.toggle('is-up', up);
    const room = Math.floor((up ? above : below) - 8);
    if (room < want) list.style.maxHeight = `${Math.max(176, room)}px`;
  };

  // Section/footer bertumpuk (mis. keduanya z-index: 2): selama panel terbuka, tiap leluhur ber-z-index
  // diangkat tepat di atas saudara berikutnya agar panel tidak tertutup. Elemen fixed/sticky
  // (navbar, tombol WA melayang) sengaja diabaikan sehingga tetap berada di atas panel.
  let lifted = [];
  const zOf = (cs) => parseInt(cs.zIndex, 10) || 0;
  const lift = () => {
    for (let el = root.parentElement; el && el !== document.body; el = el.parentElement) {
      const cs = getComputedStyle(el);
      if (cs.position === 'static' || cs.zIndex === 'auto') continue;
      let top = zOf(cs);
      for (let sib = el.nextElementSibling; sib; sib = sib.nextElementSibling) {
        const ss = getComputedStyle(sib);
        if (ss.position === 'static' || ss.position === 'fixed' || ss.position === 'sticky' || ss.zIndex === 'auto') continue;
        top = Math.max(top, zOf(ss));
      }
      lifted.push([el, el.style.zIndex]);
      el.style.zIndex = String(top + 1);
    }
  };
  const unlift = () => {
    for (const [el, z] of lifted) el.style.zIndex = z;
    lifted = [];
  };

  const onOutside = (e) => {
    if (!root.contains(e.target)) close(false);
  };
  const onViewport = () => isOpen() && place();

  const open = (pos) => {
    if (isOpen() || trigger.disabled) return;
    if (current && current !== api) current.close(false);
    current = api;
    lift();
    list.hidden = false;
    root.classList.add('is-open');
    trigger.setAttribute('aria-expanded', 'true');
    place();
    const sel = selectedPos();
    setActive(pos ?? (sel >= 0 ? sel : first()), false);
    if (items[active]) {
      const el = items[active];
      list.scrollTop = Math.max(0, el.offsetTop - (list.clientHeight - el.offsetHeight) / 2);
    }
    list.focus({ preventScroll: true });
    document.addEventListener('pointerdown', onOutside, true);
    window.addEventListener('resize', onViewport);
  };

  const close = (refocus = true) => {
    if (!isOpen()) return;
    list.hidden = true;
    root.classList.remove('is-open', 'is-up');
    trigger.setAttribute('aria-expanded', 'false');
    list.removeAttribute('aria-activedescendant');
    if (items[active]) items[active].classList.remove('is-active');
    document.removeEventListener('pointerdown', onOutside, true);
    window.removeEventListener('resize', onViewport);
    unlift();
    if (current === api) current = null;
    if (refocus) trigger.focus({ preventScroll: true });
  };

  const choose = (i, refocus = true) => {
    if (!enabled(i)) return;
    const idx = Number(items[i].dataset.index);
    const changed = nativeIndex.get.call(select) !== idx;
    nativeIndex.set.call(select, idx);
    sync();
    close(refocus);
    if (changed) {
      select.dispatchEvent(new Event('input', { bubbles: true }));
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }
  };

  // Ketik untuk lompat (type-ahead), seperti <select> native.
  let typed = '';
  let typedAt = 0;
  const typeahead = (ch) => {
    const now = Date.now();
    typed = now - typedAt > 600 ? ch : typed + ch;
    typedAt = now;
    const q = typed.toLowerCase();
    const start = typed.length === 1 ? active + 1 : active;
    for (let k = 0; k < items.length; k++) {
      const i = (start + k + items.length) % items.length;
      if (enabled(i) && items[i].textContent.trim().toLowerCase().startsWith(q)) return i;
    }
    return -1;
  };

  trigger.addEventListener('click', () => (isOpen() ? close() : open()));
  trigger.addEventListener('keydown', (e) => {
    const k = e.key;
    if (k === 'ArrowDown' || k === 'ArrowUp') {
      e.preventDefault();
      open();
    } else if (k === 'Home' || k === 'End') {
      e.preventDefault();
      open(k === 'Home' ? first() : last());
    } else if (k.length === 1 && k !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const i = typeahead(k);
      if (i >= 0) { e.preventDefault(); open(i); }
    }
  });

  list.addEventListener('keydown', (e) => {
    const k = e.key;
    if (k === 'Tab') {
      if (active >= 0) choose(active, false);
      else close(false);
      trigger.focus({ preventScroll: true }); // Tab bawaan lanjut dari tombol
      return;
    }
    let handled = true;
    if (k === 'ArrowDown') setActive(step(active, 1));
    else if (k === 'ArrowUp') setActive(step(active, -1));
    else if (k === 'Home') setActive(first());
    else if (k === 'End') setActive(last());
    else if (k === 'PageDown' || k === 'PageUp') setActive(jump(k === 'PageDown' ? 6 : -6));
    else if (k === 'Enter' || k === ' ') choose(active);
    else if (k === 'Escape') close();
    else if (k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const i = typeahead(k);
      if (i >= 0) setActive(i);
    } else handled = false;
    if (handled) {
      e.preventDefault();
      e.stopPropagation();
    }
  });
  list.addEventListener('focusout', (e) => {
    if (!root.contains(e.relatedTarget)) close(false);
  });
  // Klik di dalam panel: jangan curi fokus & jangan picu aktivasi <label> pembungkus.
  list.addEventListener('mousedown', (e) => e.preventDefault());
  list.addEventListener('click', (e) => {
    e.preventDefault();
    const el = e.target.closest('.cs__option');
    if (el) choose(items.indexOf(el));
  });
  list.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const el = e.target.closest('.cs__option');
    if (el && items[active] !== el) setActive(items.indexOf(el), false);
  });

  const api = { root, trigger, list, open, close, sync, rebuild: build };
  select._cs = api;
  build();
  mirror();
  return api;
}

export function enhanceSelects(scope, opts) {
  return [...scope.querySelectorAll('select')].map((s) => enhanceSelect(s, opts));
}
