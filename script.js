/* ============================================================
   КОНТАКТИ САЛОНУ: змінюйте лише тут.
   (На сторінках .html є запасні значення на випадок, якщо JS не завантажиться.)
   ============================================================ */
const SITE = {
  phone: '+380969990919',          // для дзвінка і Viber, у міжнародному форматі
  phoneText: '(096) 999-09-19',    // як показувати на сайті
  address: 'Рівне, вул. Богоявленська, 2',
  // Адреса для карти й маршруту, у тому вигляді, як її знаходить Google Карти
  mapQuery: 'Зодчий, вулиця Богоявленська, 2, Рівне',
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

  /* Список категорій під «Каталог» */
  const subToggle = nav.querySelector('.nav__toggle');
  const subOpen = () => subToggle.getAttribute('aria-expanded') === 'true';
  function setSub(open) { subToggle.setAttribute('aria-expanded', String(open)); }

  subToggle.addEventListener('click', () => setSub(!subOpen()));

  burger.addEventListener('click', () => {
    const open = burger.getAttribute('aria-expanded') !== 'true';
    setMenu(open);
    setSub(open); // на телефоні категорії видно одразу
  });
  nav.addEventListener('click', (e) => {
    if (e.target.closest('.nav__toggle')) return;
    if (e.target.closest('a, button')) { setMenu(false); setSub(false); }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (nav.classList.contains('is-open')) { setMenu(false); setSub(false); burger.focus(); }
    else if (subOpen()) { setSub(false); subToggle.focus(); }
  });
  document.addEventListener('click', (e) => {
    if (nav.classList.contains('is-open')) {
      if (!e.target.closest('.header')) { setMenu(false); setSub(false); }
    } else if (subOpen() && !e.target.closest('.nav__item')) setSub(false);
  });

  /* ---------- Кнопки-фільтри над товарами ---------- */
  const filters = document.querySelectorAll('[data-filter]');
  const products = document.querySelectorAll('.product[data-kind]');
  const groups = document.querySelectorAll('.shop__group');
  const shopStatus = document.getElementById('shop-status');

  filters.forEach((btn) => btn.addEventListener('click', () => {
    const kind = btn.dataset.filter; // порожній: показати всі
    let shown = 0;
    products.forEach((card) => {
      card.hidden = kind !== '' && card.dataset.kind !== kind;
      if (!card.hidden) shown += 1;
    });
    // Група без жодної видимої картки ховається разом із назвою
    groups.forEach((g) => { g.hidden = !g.querySelector('.product:not([hidden])'); });
    filters.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
    if (shopStatus) shopStatus.textContent = 'Показано товарів: ' + shown;
  }));

  /* ---------- Віконце «Дізнатися ціну» ---------- */
  const dialog = document.getElementById('price-dialog');
  const form = document.getElementById('price-form');
  const category = document.getElementById('price-category');
  const details = document.getElementById('price-details');
  const hint = document.getElementById('price-hint');
  const productLine = document.getElementById('price-product');
  let product = ''; // назва товару з картки

  function setProduct(name) {
    product = name || '';
    if (!productLine) return;
    productLine.textContent = product ? 'Товар: ' + product : '';
    productLine.hidden = !product;
  }

  document.addEventListener('click', (e) => {
    const trigger = e.target.closest('[data-price]');
    if (!trigger) return;
    e.preventDefault();
    // З картки: її категорія. На сторінці категорії: категорія сторінки (data-category у body).
    // Деінде: «Оберіть товар».
    const preset = trigger.dataset.price || document.body.dataset.category;
    if (preset) category.value = preset;
    else category.selectedIndex = 0;
    setProduct(trigger.dataset.product);
    hint.textContent = '';
    if (typeof dialog.showModal === 'function') {
      dialog.showModal();
      category.focus();
    } else {
      window.location.href = tel; // дуже старий браузер: просто дзвінок
    }
  });

  // Обрали іншу категорію: назва товару з картки вже не підходить
  category.addEventListener('change', () => setProduct(''));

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
    let text = 'Добрий день! Цікавить ціна: ' + category.value + (product ? ', ' + product : '') + '.';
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
