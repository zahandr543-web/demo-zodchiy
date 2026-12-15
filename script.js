/* ============================================================
   КОНТАКТИ САЛОНУ: змінюйте лише тут.
   (У index.html є запасні значення на випадок, якщо JS не завантажиться.)
   ============================================================ */
const SITE = {
  phone: '+380969990919',          // для дзвінка і Viber, у міжнародному форматі
  phoneText: '(096) 999-09-19',    // як показувати на сайті
  address: 'Рівне, вул. Богоявленська, 2',
  // Адреса для карти й маршруту, у тому вигляді, як її знаходить Google Карти
  mapQuery: 'вулиця Богоявленська, 2, Рівне, Рівненська область, 33000',
  hoursShort: 'Пн-пт 10:00-18:00, сб 10:00-14:00',
  hours: [
    ['Понеділок - п\'ятниця', '10:00-18:00'],
    ['Субота', '10:00-14:00'],
    ['Неділя', 'вихідний'],
  ],
};

(function () {
  'use strict';

  const tel = 'tel:' + SITE.phone;
  const viber = 'viber://chat?number=' + encodeURIComponent(SITE.phone);
  const mapQuery = encodeURIComponent(SITE.mapQuery || SITE.address);

  /* ---------- Підставляємо контакти ---------- */
  const binders = {
    'phone': (el) => { el.href = tel; el.textContent = SITE.phoneText; },
    'phone-href': (el) => { el.href = tel; },
    'phone-text': (el) => { el.textContent = SITE.phoneText; },
    'viber-href': (el) => { el.href = viber; },
    'address': (el) => { el.textContent = SITE.address; },
    'hours-short': (el) => { el.textContent = SITE.hoursShort; },
    'hours': (el) => {
      el.replaceChildren(...SITE.hours.map(([day, time]) => {
        const row = document.createElement('div');
        const dt = document.createElement('dt');
        const dd = document.createElement('dd');
        dt.textContent = day;
        dd.textContent = time;
        row.append(dt, dd);
        return row;
      }));
    },
    'hours-lines': (el) => {
      el.replaceChildren();
      SITE.hours.forEach(([day, time], i) => {
        if (i) el.append(document.createElement('br'));
        el.append(day + ': ' + time);
      });
    },
    'route-href': (el) => { el.href = 'https://www.google.com/maps/dir/?api=1&destination=' + mapQuery; },
    'map-src': (el) => { el.src = 'https://www.google.com/maps?q=' + mapQuery + '&z=17&output=embed'; },
  };

  document.querySelectorAll('[data-bind]').forEach((el) => {
    const fn = binders[el.dataset.bind];
    if (fn) fn(el);
  });

  /* ---------- Меню-бургер ---------- */
  const burger = document.querySelector('.burger');
  const nav = document.getElementById('nav');

  function setMenu(open) {
    burger.setAttribute('aria-expanded', String(open));
    burger.setAttribute('aria-label', open ? 'Закрити меню' : 'Відкрити меню');
    nav.classList.toggle('is-open', open);
  }

  burger.addEventListener('click', () => setMenu(burger.getAttribute('aria-expanded') !== 'true'));
  nav.addEventListener('click', (e) => { if (e.target.closest('a, button')) setMenu(false); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && nav.classList.contains('is-open')) { setMenu(false); burger.focus(); }
  });
  document.addEventListener('click', (e) => {
    if (nav.classList.contains('is-open') && !e.target.closest('.header')) setMenu(false);
  });

  /* ---------- Віконце «Дізнатися ціну» ---------- */
  const dialog = document.getElementById('price-dialog');
  const form = document.getElementById('price-form');
  const category = document.getElementById('price-category');
  const details = document.getElementById('price-details');
  const hint = document.getElementById('price-hint');

  document.addEventListener('click', (e) => {
    const trigger = e.target.closest('[data-price]');
    if (!trigger) return;
    e.preventDefault();
    // З картки: її категорія. Із загальної кнопки: «Оберіть товар».
    if (trigger.dataset.price) category.value = trigger.dataset.price;
    else category.selectedIndex = 0;
    hint.textContent = '';
    if (typeof dialog.showModal === 'function') {
      dialog.showModal();
      category.focus();
    } else {
      window.location.href = tel; // дуже старий браузер: просто дзвінок
    }
  });

  dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());

  // Посилання на сторінку з #price одразу відкриває віконце
  if (location.hash === '#price' && typeof dialog.showModal === 'function') {
    dialog.showModal();
    category.focus();
  }

  // Клік поза віконцем (по затемненню) закриває його
  dialog.addEventListener('click', (e) => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    if (!inside) dialog.close();
  });

  function buildMessage() {
    let text = 'Добрий день! Цікавить ціна: ' + category.value + '.';
    const extra = details.value.trim();
    if (extra) text += ' Розмір або побажання: ' + extra;
    return text;
  }

  async function copy(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (err) { /* переходимо до запасного способу */ }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    dialog.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
    ta.remove();
    return ok;
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const ok = await copy(buildMessage());
    hint.textContent = ok
      ? 'Запит скопійовано, вставте його в чат'
      : 'Не вдалося скопіювати. Напишіть нам у Viber: ' + SITE.phoneText;
    setTimeout(() => { window.location.href = viber; }, 700);
  });
})();
