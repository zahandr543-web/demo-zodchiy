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

  /* ---------- Фільтри над товарами, «Показати ще» ---------- */
  const filters = document.querySelectorAll('[data-filter]');
  const products = document.querySelectorAll('.shop .product');
  const groups = document.querySelectorAll('.shop__group');
  const shopStatus = document.getElementById('shop-status');
  const series = document.getElementById('series'); // список серій або колекцій, є лише на сторінці виробника
  const seriesItems = series ? [...series.children].slice(1) : [];
  const more = document.getElementById('more');     // кнопка «Показати ще», є лише там, де карток багато
  const first = more ? Number(more.dataset.first) : Infinity;
  const shopJson = document.getElementById('shop-data'); // виконання моделей, записує data/build.py
  const shop = shopJson ? JSON.parse(shopJson.textContent) : null;
  const index = new Map([...products].map((card, i) => [card, i])); // картка: її номер у shop.cards
  const byNumber = shop && shop.order ? shop.order.map((i) => products[i]) : [...products];
  const startOf = (card) => (shop && shop.start ? shop.start[index.get(card)] : 0); // виконання, з якого картка починається без фільтра
  const shown = new Map([...products].map((card) => [card, startOf(card)])); // картка: яке виконання на ній зараз
  let order = [...products]; // порядок на сторінці. Без фільтра колекції йдуть упереміш, із фільтром за номером
  let kind = '';     // порожній: показати всі
  let limit = first; // скільки карток видно зараз

  const variantsOf = (card) => (shop ? shop.cards[index.get(card)] : [{ kind: card.dataset.kind, series: [] }]);

  function picture(photo, lazy) {
    if (!photo) {
      const stub = document.createElement('span');
      stub.className = 'product__nophoto';
      stub.textContent = 'Фото додамо';
      return stub;
    }
    const img = document.createElement('img');
    if (lazy) img.loading = 'lazy';
    [img.src, img.width, img.height, img.alt] = photo;
    return img;
  }

  // Картка показує те виконання, яке підходить під фільтр
  function showVariant(card, variant) {
    if (shown.get(card) === variant) return;
    shown.set(card, variant);
    const v = variantsOf(card)[variant];
    const zoom = card.querySelector('[data-model]');
    const ask = card.querySelector('[data-price]');
    zoom.replaceChildren(picture(v.photo, true));
    zoom.setAttribute('aria-label', 'Детальніше: ' + v.name);
    ask.dataset.product = v.name;
    ask.setAttribute('aria-label', 'Дізнатися ціну: ' + v.name);
  }

  function showProducts() {
    const picked = series ? series.value : '';
    const plain = kind === '' && picked === '';
    if (shop && shop.order) {
      const next = plain ? [...products] : byNumber;
      if (next.some((card, i) => card !== order[i])) {
        order = next;
        order[0].parentElement.append(...order);
      }
    }
    let found = 0;
    order.forEach((card) => {
      const variant = plain ? startOf(card) : variantsOf(card).findIndex((v) => (kind === '' || v.kind === kind)
        && (picked === '' || v.series.includes(picked)));
      const fits = variant !== -1;
      if (fits) found += 1;
      if (fits && shop) showVariant(card, variant);
      card.hidden = !fits || found > limit;
    });
    // Група без жодної видимої картки ховається разом із назвою
    groups.forEach((g) => { g.hidden = !g.querySelector('.product:not([hidden])'); });
    if (more) more.hidden = found <= limit;
    if (shopStatus) shopStatus.textContent = found > limit ? 'Показано ' + limit + ' з ' + found : 'Показано: ' + found;
  }

  filters.forEach((btn) => btn.addEventListener('click', () => {
    kind = btn.dataset.filter;
    limit = first;
    filters.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
    if (series) {
      // У списку лишається тільки те, що є в обраному виді
      const was = series.value;
      const fit = seriesItems.filter((el) => kind === '' || el.dataset.kind.split('|').includes(kind));
      series.replaceChildren(series.options[0], ...fit);
      series.value = [...series.options].some((o) => o.value === was) ? was : '';
    }
    showProducts();
  }));

  if (series) series.addEventListener('change', () => { limit = first; showProducts(); });

  if (more) {
    more.addEventListener('click', () => {
      const next = order.filter((card) => !card.hidden).length;
      limit += first;
      showProducts();
      // Переводимо фокус на першу нову картку, щоб із клавіатури не починати спочатку
      const card = order.filter((c) => !c.hidden)[next];
      if (card) card.querySelector('button').focus({ preventScroll: true });
    });
    showProducts();
  }

  /* ---------- Віконце «Дізнатися ціну» ---------- */
  const dialog = document.getElementById('price-dialog');
  const form = document.getElementById('price-form');
  const category = document.getElementById('price-category');
  const details = document.getElementById('price-details');
  const hint = document.getElementById('price-hint');
  const productLine = document.getElementById('price-product');
  const priceTitle = document.getElementById('dialog-title');
  const intro = dialog.querySelector('.dialog__intro');
  const introText = intro.textContent;
  const modelDialog = document.getElementById('model-dialog'); // є лише на сторінці виробника
  let product = ''; // назва товару з картки
  let brand = '';   // виробник із плитки «Запитати моделі»
  let askModel = false; // блок «Сподобалась модель?»: клієнт вписує назву моделі
  const sizeExample = details.placeholder;
  const detailsLabel = details.closest('.field').querySelector('.field__label');
  const detailsText = detailsLabel.innerHTML;

  function setExample() {
    if (askModel) { details.placeholder = 'Назва з картки або сайту виробника'; return; }
    details.placeholder = category.value === 'міжкімнатні двері' ? 'Наприклад, 80x200' : sizeExample;
  }
  category.addEventListener('change', setExample);

  // Товар або виробник уже відомий: питати «Що цікавить» не треба
  function setSubject(newProduct, newBrand, newAskModel) {
    if (askModel !== Boolean(newAskModel)) details.value = ''; // назва моделі не потрапляє в поле розміру і навпаки
    askModel = Boolean(newAskModel);
    if (askModel) detailsLabel.textContent = 'Назва моделі';
    else detailsLabel.innerHTML = detailsText;
    product = newProduct || '';
    brand = newBrand || '';
    const known = Boolean(product || brand);
    productLine.textContent = brand ? 'Виробник: ' + brand + ', ' + category.value : 'Товар: ' + product;
    productLine.hidden = !known;
    category.closest('.field').hidden = known;
    intro.textContent = askModel ? 'Впишіть назву моделі. Запит скопіюється, лишиться вставити його в чат.' : known
      ? 'Вкажіть розмір, якщо знаєте. Запит скопіюється, лишиться вставити його в чат.'
      : introText;
  }

  function openPrice() {
    setExample();
    dialog.showModal();
    // Поле категорії сховане: фокус на заголовок, щоб на телефоні не вискакувала клавіатура
    if (product || brand) priceTitle.focus();
    else category.focus();
  }
  priceTitle.tabIndex = -1;

  document.addEventListener('click', (e) => {
    const trigger = e.target.closest('[data-price]');
    if (!trigger) return;
    e.preventDefault();
    // З картки: її категорія. На сторінці категорії: категорія сторінки (data-category у body).
    // Деінде: «Оберіть товар».
    const preset = trigger.dataset.price || document.body.dataset.category;
    if (preset) category.value = preset;
    else category.selectedIndex = 0;
    setSubject(trigger.dataset.product, trigger.dataset.brand, 'askModel' in trigger.dataset);
    hint.textContent = '';
    if (modelDialog && modelDialog.open) modelDialog.close();
    if (typeof dialog.showModal === 'function') {
      openPrice();
    } else {
      window.location.href = tel; // дуже старий браузер: просто дзвінок
    }
  });

  // Посилання на сторінку з #price одразу відкриває віконце
  if (location.hash === '#price' && typeof dialog.showModal === 'function') openPrice();

  // Віконце закриває хрестик або клік поза ним (по затемненню)
  document.querySelectorAll('dialog').forEach((d) => {
    d.querySelector('[data-close]').addEventListener('click', () => d.close());
    d.addEventListener('click', (e) => {
      if (e.target !== d) return;
      const r = d.getBoundingClientRect();
      const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      if (!inside) d.close();
    });
  });

  /* ---------- Віконце моделі: більше фото, перемикач виконань, характеристики ---------- */
  if (modelDialog) {
    const photoBox = document.getElementById('model-photo');
    const title = document.getElementById('model-title');
    const switcher = document.getElementById('model-variants');
    const infoList = document.getElementById('model-info');
    const price = document.getElementById('model-price');
    let variants = []; // виконання відкритої моделі
    let current = null;
    let heldWidth = 0;

    const showModel = (v) => {
      current = v;
      variants.forEach((x, i) => photoBox.children[i].classList.toggle('is-off', x !== v));
      title.textContent = v.name.replace('модель ', 'модель\u00a0'); // номер не відривається від слова
      price.dataset.product = v.name;
      infoList.replaceChildren(...shop.info[v.info].map(([label, lines]) => {
        const row = document.createElement('div');
        const dt = document.createElement('dt');
        const dd = document.createElement('dd');
        dt.textContent = label;
        dd.append(...lines.map((line) => {
          const span = document.createElement('span');
          span.textContent = line;
          return span;
        }));
        row.append(dt, dd);
        return row;
      }));
      [...switcher.children].forEach((b) => b.setAttribute('aria-pressed', String(b.textContent === v.label)));
    };

    // Усі фото моделі лежать одне на одному, видно лише вибране: завантажуються одразу, і місце під ними не змінюється
    const stackPhotos = () => photoBox.replaceChildren(...variants.map((v) => {
      const photo = v.big || v.photo;
      const el = picture(photo);
      if (photo) {
        el.style.setProperty('--w', photo[1]);
        el.style.setProperty('--h', photo[2]);
      }
      return el;
    }));

    // Назва й дані одразу займають стільки місця, скільки треба найдовшому виконанню, щоб текст не стрибав
    const holdText = () => {
      heldWidth = window.innerWidth;
      title.style.minHeight = '';
      infoList.style.removeProperty('--hold');
      if (variants.length < 2) return;
      const now = current;
      const heights = variants.map((v) => { showModel(v); return [Math.ceil(title.getBoundingClientRect().height), infoList.scrollHeight]; });
      title.style.minHeight = Math.max(...heights.map((h) => h[0])) + 'px';
      infoList.style.setProperty('--hold', Math.max(...heights.map((h) => h[1])) + 1 + 'px');
      showModel(now);
    };
    window.addEventListener('resize', () => {
      if (modelDialog.open && window.innerWidth !== heldWidth) holdText();
    });

    document.addEventListener('click', (e) => {
      const opener = e.target.closest('[data-model]');
      if (!opener) return;
      const card = opener.closest('.product');
      variants = variantsOf(card);
      switcher.hidden = variants.length < 2;
      modelDialog.classList.toggle('dialog--variants', variants.length > 1);
      switcher.replaceChildren(...(variants.length < 2 ? [] : variants.map((v) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'filter';
        btn.textContent = v.label;
        btn.addEventListener('click', () => showModel(v));
        return btn;
      })));
      price.dataset.price = card.querySelector('[data-price]').dataset.price;
      stackPhotos();
      showModel(variants[shown.get(card)]);
      modelDialog.showModal();
      holdText();
      infoList.scrollTop = 0;
      document.getElementById('model-scroll').scrollTop = 0; // на телефоні прокручується лише середина віконця
    });
  }

  function buildMessage() {
    let text = brand
      ? 'Добрий день! Цікавлять ' + category.value + ' ' + brand + '. Які моделі є?'
      : 'Добрий день! Цікавить ціна: ' + category.value + (product ? ', ' + product : '') + '.';
    const extra = details.value.trim();
    if (askModel && extra) return 'Добрий день! Сподобалась модель: ' + category.value + ' ' + brand + ', ' + extra + '. Яка ціна?';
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
