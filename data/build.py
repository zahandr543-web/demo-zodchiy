"""Збирає каталог дверей із data/models.csv, data/collections.csv і data/brands.csv.

Запуск із папки сайту:  python data/build.py

Що робить:
- index.html: оновлює лише картки моделей (між позначками МОДЕЛІ) і плитки виробників (між позначками ВИРОБНИКИ);
- vhidni-dveri.html, mizhkimnatni-dveri.html: оновлює лише плитки виробників (між позначками КАТАЛОГ);
- сторінки виробників із brands.csv (bulat.html, bastion.html та інші): створює повністю, руками їх не правте.
Кількість моделей на плитках і в лічильниках рахується сама.

Усі таблиці: розділювач «;», кодування UTF-8. Кілька значень в одній клітинці розділяє « | ».

models.csv: один рядок = одне виконання моделі.
- «показувати»: «ні» ховає рядок із сайту, дані лишаються. Порожньо або «так» = видно.
- «картка»: рядки одного виробника з однаковим номером стають однією карткою з перемикачем, у порядку рядків.
  Порожньо = окрема картка.
- «назва картки»: лише якщо назва спільної картки не має складатися з назв через « / ».
- «фото» для картки, «велике фото» для віконця (якщо порожнє, там те саме фото). Порожнє «фото» = «Фото додамо».
- «опис фото»: якщо порожній, береться назва моделі.
- «полотно» (глухі або зі склом) і «розміри» видно у віконці, порожнє не показується.
- «кольори»: якщо їх понад 15, у віконці видно перші 6 і рядок «Інші кольори на сайті виробника».
Звідки взято дані моделей, записано в materials/dzherela.csv: ця тека не публікується, для збірки таблиця не потрібна.

collections.csv: спільні дані колекції. «показувати» = «ні» ховає всю колекцію.
Те, що вписано в models.csv у «кольори», важливіше за кольори колекції.

brands.csv: один рядок = сторінка виробника.
- «сайт»: куди веде кнопка «Перейти на сайт виробника». Порожньо = кнопки немає.
- «вступ»: коротке речення під заголовком сторінки, може бути порожнім.
- «показувати» = «ні»: сторінки немає, на плитці стоїть «Запитати моделі».
"""
import csv, html, json, re, struct
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

CATEGORIES = {  # категорія в models.csv: її сторінка і назва
    "вхідні двері": ("vhidni-dveri.html", "Вхідні двері"),
    "міжкімнатні двері": ("mizhkimnatni-dveri.html", "Міжкімнатні двері"),
}

DEFAULT = dict(series=("", ""), first=[], tile="", photo_note="", on_order=[], details=True)
SPECIAL = {  # особливі налаштування сторінок, решта береться з brands.csv
    "Булат": dict(
        series=("Серія", "Усі серії"),
        on_order=["Стандарт", "Гарант", "Тренд", "Альфа", "Смарт Електро", "Revolution", "Power"],
        details=False,
    ),
    "Art Door": dict(
        series=("Колекція", "Усі колекції"),
        first=["RTR-02", "M-102", "PREMIO 05", "CTD-212"],  # початок сторінки без фільтра, далі всі колекції впереміш
        tile="RTR-02",  # фото на плитці виробника
        photo_note="Колір на фото може відрізнятися від вибраного",
        details=False,
    ),
}

HOME = [("Булат", "Модель 705"), ("Булат", "Модель 706"), ("Art Door", "RTR-02"), ("Art Door", "PREMIO 05")]  # картки на головній

FILTER_FROM = 10  # якщо карток менше, фільтра на сторінці немає
MANY_COLORS, FEW_COLORS = 15, 6  # якщо кольорів більше ніж 15, у віконці видно перші 6 і рядок MORE_COLORS
MORE_COLORS = "Інші кольори на сайті виробника"
FIRST = 24  # скільки карток видно до «Показати ще»; для script.js передається через data-first
mark = lambda name: (f"<!-- {name}: початок -->", f"<!-- {name}: кінець -->")
START, END = mark("КАТАЛОГ")
ASK = "Наявність і ціну уточнимо у Viber або телефоном."

esc = lambda s: html.escape(s, quote=True)
many = lambda s: [x.strip() for x in s.split("|") if x.strip()]
uniq = lambda xs: list(dict.fromkeys(xs))
cap = lambda s: s[:1].upper() + s[1:]


def plural(n, one="модель", few="моделі", lots="моделей"):
    if n % 10 == 1 and n % 100 != 11: return f"{n} {one}"
    if n % 10 in (2, 3, 4) and n % 100 not in (12, 13, 14): return f"{n} {few}"
    return f"{n} {lots}"


# ---------- Дані ----------

def read(name):
    with open(ROOT / "data" / name, encoding="utf-8-sig", newline="") as f:
        rows = [{k: (v or "").strip() for k, v in r.items()} for r in csv.DictReader(f, delimiter=";")]
    for i, r in enumerate(rows, 2):
        assert r["показувати"].lower() in ("", "так", "ні"), f'{name}, рядок {i}: у «показувати» має бути «так» або «ні»'
        r["видно"] = r["показувати"].lower() != "ні"
    return rows


PAGES = {  # виробники, у яких є своя сторінка
    b["виробник"]: {**DEFAULT, "file": b["сторінка"], "site": b["сайт"], "lead": b["вступ"], **SPECIAL.get(b["виробник"], {})}
    for b in read("brands.csv") if b["видно"]
}
assert all(not p["site"] or p["site"].startswith("https://") for p in PAGES.values()), "brands.csv: адреса сайту має починатися з https://"


def load():
    """Картки: список списків. У кожній картці одне або кілька виконань, приховані вже прибрано."""
    collections = {(c["виробник"], c["колекція"]): c for c in read("collections.csv")}
    with_collections = {brand for brand, _ in collections}
    seen, cards = set(), {}
    for i, m in enumerate(read("models.csv"), 2):
        assert m["категорія"] in CATEGORIES, f'рядок {i}: невідома категорія «{m["категорія"]}»'
        assert m["виробник"] and m["назва"], f"рядок {i}: немає виробника або назви"
        assert (key := (m["виробник"], m["назва"])) not in seen, f"рядок {i}: повтор {key}"
        seen.add(key)
        for c in ("фото", "велике фото"):
            assert not m[c] or (ROOT / m[c]).is_file(), f"рядок {i}: немає файлу {m[c]}"
        m["колекція"] = collections.get((m["виробник"], m["серія для фільтра"]))
        assert m["колекція"] or m["виробник"] not in with_collections, f'рядок {i}: колекції «{m["серія для фільтра"]}» немає в collections.csv'
        if m["видно"] and (not m["колекція"] or m["колекція"]["видно"]):
            cards.setdefault((m["виробник"], m["картка"] or f"рядок {i}"), []).append(m)
    return list(cards.values())


def model_name(m):
    """Виробник, модель і виконання, як вони потрапляють у текст для Viber."""
    n = m["назва"]
    n = f'{m["виробник"]}, м{n[1:]}' if n.startswith("Модель ") else f'{m["виробник"]} {n}'
    return f'{n}, {m["виконання"]}' if m["виконання"] else n


def card_title(card):
    names = [m["назва"] for m in card]
    if len(card) > 1 and card[0]["назва картки"]: names = [card[0]["назва картки"]]
    if len(names) == 1: return esc(names[0]).replace("модель ", "модель&nbsp;")
    return " ".join(f'<span class="nowrap">{esc(n)}{" /" if n != names[-1] else ""}</span>' for n in names)  # риска не переходить на новий рядок


def colors(m):
    return many(m["кольори"]) or (many(m["колекція"]["кольори"]) if m["колекція"] else [])


# ---------- Фото ----------

def webp_size(path):
    b = path.read_bytes()[:30]
    if b[12:16] == b"VP8 ": w, h = struct.unpack("<HH", b[26:30]); return w & 0x3FFF, h & 0x3FFF
    if b[12:16] == b"VP8L": n = int.from_bytes(b[21:25], "little"); return (n & 0x3FFF) + 1, (n >> 14 & 0x3FFF) + 1
    if b[12:16] == b"VP8X": return int.from_bytes(b[24:27], "little") + 1, int.from_bytes(b[27:30], "little") + 1
    raise ValueError(f"не webp: {path}")


def alt(m):
    return m["опис фото"] or f'{CATEGORIES[m["категорія"]][1]} {model_name(m)}'


def photo(m, lazy):
    if not m["фото"]: return '<span class="product__nophoto">Фото додамо</span>'
    w, h = webp_size(ROOT / m["фото"])
    return f'<img src="{m["фото"]}" width="{w}" height="{h}"{" loading=" + chr(34) + "lazy" + chr(34) if lazy else ""} alt="{esc(alt(m))}">'


# ---------- Плитки виробників ----------

def tiles(cat, cards):
    out = ""
    for i, brand in enumerate(uniq(c[0]["виробник"] for c in cards)):
        own = [c for c in cards if c[0]["виробник"] == brand]
        page = PAGES.get(brand)
        with_photo = [m for c in own for m in c if m["фото"]] or own[0]
        pic = photo(next((m for m in with_photo if page and m["назва"] == page["tile"]), with_photo[0]), lazy=i >= 4)
        if page: tag, note = f'a class="maker" href="{page["file"]}"', plural(len(own))
        else: tag, note = f'button class="maker maker--ask" type="button" data-price="{cat}" data-brand="{esc(brand)}"', "Запитати моделі"
        out += f'''          <li>
            <{tag}>
              <span class="product__frame">{pic}</span>
              <span class="maker__body">
                <span class="maker__name">{esc(brand)}</span>
                <span class="maker__note">{note}</span>
              </span>
            </{tag.split()[0]}>
          </li>
'''
    return f'''{START}
    <section class="section shop" aria-labelledby="shop-title">
      <div class="container">
        <h2 class="sr-only" id="shop-title">Виробники</h2>
        <p class="shop__note">Оберіть виробника, щоб подивитися моделі. {ASK}</p>
        <ul class="makers">
{out}        </ul>
      </div>
    </section>
    {END}'''


# ---------- Головна ----------

def home_models(cards):
    """Картки моделей із HOME. Фото й назва ведуть на каталог виробника."""
    out, models = "", {(m["виробник"], m["назва"]): m for c in cards for m in c}
    for key in HOME:
        if not (m := models.get(key)): continue  # модель сховано
        name, page = esc(model_name(m)), PAGES[m["виробник"]]["file"]
        out += f'''          <li class="product">
            <a class="product__frame" href="{page}">{photo(m, lazy=True)}</a>
            <div class="product__body">
              <h3 class="product__title"><a href="{page}"><span class="product__brand">{esc(m["виробник"])}</span> {esc(m["назва"])}</a></h3>
              <ul class="product__facts">{facts([m])}</ul>
              <button class="btn btn--outline product__btn" type="button" data-price="{m["категорія"]}" data-product="{name}" aria-label="Дізнатися ціну: {name}">Дізнатися ціну</button>
            </div>
          </li>
'''
    return f"        <ul class=\"shop__grid\">\n{out}        </ul>\n"


def home_brands(cards):
    """Плитки виробників: є сторінка, тоді посилання, немає, тоді віконце ціни."""
    out = ""
    for cat, (_, title) in CATEGORIES.items():
        out += f'''        <div class="brands__group">
          <h3 class="brands__subtitle">{title}</h3>
          <ul class="brands__row">
'''
        for brand in uniq(c[0]["виробник"] for c in cards if c[0]["категорія"] == cat):
            page = PAGES.get(brand)
            own = [c for c in cards if c[0]["виробник"] == brand]
            if page: tag, note = f'a class="brand brand--ask" href="{page["file"]}"', plural(len(own))
            else: tag, note = f'button class="brand brand--ask" type="button" data-price="{cat}" data-brand="{esc(brand)}"', "Запитати моделі"
            out += f'            <li><{tag}><span class="brand__name">{esc(brand)}</span> <span class="brand__note">{note}</span></{tag.split()[0]}></li>\n'
        out += "          </ul>\n        </div>\n"
    return out


# ---------- Сторінка виробника ----------

def start(card, first):
    """Номер виконання, з якого картка починається без фільтра."""
    return next((i for i, m in enumerate(card) if m["назва"] in first), 0)


def mixed(cards, first):
    """Перші FIRST карток: спершу моделі з first, далі по одній з кожної колекції по колу. Решта: у порядку models.csv."""
    out = []
    for name in first: out += [c for c in cards if any(m["назва"] == name for m in c) and not any(c is x for x in out)]
    queues = {}
    for c in cards:
        if not any(c is x for x in out): queues.setdefault(c[0]["серія для фільтра"], []).append(c)
    while len(out) < min(FIRST, len(cards)):
        out += [q.pop(0) for q in queues.values() if q]
    out = out[:FIRST]
    return out + [c for c in cards if not any(c is x for x in out)]


def facts(card):
    """Позначки на картці: характеристики, виконання, кількість кольорів."""
    out = uniq([f for m in card for f in many(m["характеристики"])] + [cap(m["виконання"]) for m in card if m["виконання"]])
    if PAGES[card[0]["виробник"]]["details"]:
        m, shades = card[0], [s for s in colors(card[0]) if " / " not in s and ": " not in s]
        out = uniq([cap(x) for x in (m["вид"], m["полотно"]) if x] + out)
        if shades: out.append(shades[0] if len(shades) == 1 else plural(len(shades), "колір", "кольори", "кольорів"))
    n = len(colors(card[0]))
    if card[0]["колекція"] and n > 1: out.append(plural(n, "колір", "кольори", "кольорів"))
    return "".join(f"<li>{esc(f)}</li>" for f in out)


def card_html(card, i, first):
    m = card[start(card, first)]
    name = esc(model_name(m))
    group = f'<span class="product__brand">{esc(m["серія для фільтра"])}</span> ' if m["колекція"] else ""
    return f'''          <li class="product">
            <button class="product__frame product__zoom" type="button" data-model aria-label="Детальніше: {name}">{photo(m, lazy=i >= 4)}</button>
            <div class="product__body">
              <h3 class="product__title">{group}{card_title(card)}</h3>
              <ul class="product__facts">{facts(card)}</ul>
              <button class="btn btn--outline product__btn" type="button" data-price="{m["категорія"]}" data-product="{name}" aria-label="Дізнатися ціну: {name}">Дізнатися ціну</button>
            </div>
          </li>
'''


def by_series(card, value):
    """Рядки для віконця. Якщо в серій спільної картки значення різні, перед кожним стоїть назва серії."""
    lists = [value(m) for m in card]
    if all(x == lists[0] for x in lists): return lists[0]
    return [f'{m["серія для фільтра"]}: {x}' for m, xs in zip(card, lists) for x in xs]


def few_colors(shades):
    """Перші FEW_COLORS кольорів, якщо їх понад MANY_COLORS. «Група: колір, колір» рахується за кольорами, а не за рядками."""
    groups = [(head + sep, names.split(", ")) for head, sep, names in (s.rpartition(": ") for s in shades)]
    if sum(len(names) for _, names in groups) <= MANY_COLORS: return shades, []
    out, left = [], FEW_COLORS
    for head, names in groups:
        if left > 0: out.append(head + ", ".join(names[:left]))
        left -= len(names)
    return out, [MORE_COLORS]


def info(m, card):
    """Рядки віконця: [назва, [значення, ...]]. Чого в даних немає, того немає й у віконці."""
    c, rows, details = m["колекція"], [], PAGES[m["виробник"]]["details"]
    if details:
        entrance = m["категорія"] == "вхідні двері"
        if entrance and m["вид"]: rows.append(["Призначення", [cap(m["вид"])]])
        if leaf := m["полотно"] or ("" if entrance else m["вид"]): rows.append(["Полотно", [cap(leaf)]])
    if c: rows.append(["Колекція", [c["колекція"]]])
    lines = uniq(s for v in card for s in many(v["серії"]))
    if lines: rows.append(["Серії" if len(lines) > 1 else "Серія", lines])
    shades = colors(m) if c else by_series(card, colors)
    label = "Кольори" if len(shades) > 1 else "Колір"
    total, (shades, more) = len(shades), few_colors(shades)
    if any(" / " in s for s in shades): label += " (зовні / всередині)"
    elif (c or details and not any(": " in s for s in shades)) and total > 1: label, shades = f"{label} ({total})", [", ".join(shades)]
    if shades: rows.append([label, shades + more])
    width = by_series(card, lambda v: many(v["ширина"]))
    if width: rows.append(["Ширина", width])
    if m["розміри"]: rows.append(["Розміри", many(m["розміри"])])
    rows += [[cap(k), many(c[k])] for k in ("розміри", "товщина полотна", "фурнітура") if c and c[k]]
    if c and c["скло"] and m["вид"] == "зі склом": rows.append(["Скло", [c["скло"]]])  # останнім: під час перемикання інші рядки стоять на місці
    glue = lambda s: re.sub(r"(?<=\d) (?=см|мм)", "\u00a0", s)  # число не відривається від одиниці
    return [[label, [glue(x) for x in xs]] for label, xs in rows]


def shop_data(cards, by_number, first):
    """Дані для фільтра, перемикача й віконця. Однакові набори характеристик записані один раз.
    order: порядок карток за номером, якщо на сторінці вони спершу йдуть упереміш.
    start: з якого виконання починається кожна картка без фільтра."""
    blocks, out = [], []
    for card in cards:
        variants = []
        for m in card:
            rows = info(m, card)
            if rows not in blocks: blocks.append(rows)
            v = dict(name=model_name(m), label=", ".join(x for x in (m["назва"], m["виконання"]) if x), kind=m["вид"], series=many(m["серія для фільтра"]), info=blocks.index(rows))
            if m["фото"]: v["photo"] = [m["фото"], *webp_size(ROOT / m["фото"]), alt(m)]
            if m["велике фото"]: v["big"] = [m["велике фото"], *webp_size(ROOT / m["велике фото"]), alt(m) + ", зовні та всередині"]
            variants.append(v)
        out.append(variants)
    data = dict(info=blocks, cards=out)
    if by_number is not cards: data["order"] = [next(i for i, c in enumerate(cards) if c is n) for n in by_number]
    if first: data["start"] = [start(c, first) for c in cards]
    text = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    return f'  <script type="application/json" id="shop-data">{text}</script>\n'


def filters(brand, cards):
    """Кнопки за видом і список серій або колекцій. Якщо вибирати немає з чого, фільтра немає."""
    if len(cards) < FILTER_FROM: return ""
    models = [m for c in cards for m in c]
    kinds = uniq(m["вид"] for m in models if m["вид"])
    out = ""
    if len(kinds) > 1:
        btn = '            <button class="filter" type="button" data-filter="{}" aria-pressed="{}">{}</button>\n'
        out += btn.format("", "true", "Усі") + "".join(btn.format(esc(k), "false", esc(cap(k))) for k in kinds)
    where = {}  # серія: у яких видах вона є
    for m in models:
        for s in many(m["серія для фільтра"]): where.setdefault(s, []).append(m["вид"])
    where = {s: [k for k in kinds if k in ks] for s, ks in where.items()}
    if len(where) > 1:
        label, every = PAGES[brand]["series"]
        option = lambda s, more="", pad="": f'{pad}              <option value="{esc(s)}"{more}>{esc(s)}</option>\n'
        if all(len(ks) == 1 for ks in where.values()):  # у кожного виду свої серії: список із підзаголовками
            items = "".join(f'              <optgroup label="{esc(cap(k))}" data-kind="{esc(k)}">\n{"".join(option(s, pad="  ") for s, ks in where.items() if ks == [k])}              </optgroup>\n' for k in kinds)
        else:
            items = "".join(option(s, f' data-kind="{esc("|".join(ks))}"') for s, ks in where.items())
        out += f'''            <select class="filter filter--series" id="series" aria-label="{label}">
              <option value="">{every}</option>
{items}            </select>
'''
    if not out: return ""
    return f'''        <div class="shop__bar">
          <div class="filters" role="group" aria-label="Що показати">
{out}          </div>
          <p class="shop__note" id="shop-status" role="status">{plural(len(cards))}</p>
        </div>
'''


def site_block(brand, cat):
    """Під картками: перехід на сайт виробника, Viber, куди надсилають назву моделі, і дзвінок."""
    site = PAGES[brand]["site"]
    link = f'''          <div class="site-more__row">
            <h2 class="strip__title">Більше моделей на сайті {esc(brand)}</h2>
            <a class="btn btn--outline" href="{esc(site)}" target="_blank" rel="noopener">Перейти на сайт виробника<span class="sr-only"> {esc(brand)}, відкриється в новій вкладці</span></a>
          </div>
''' if site else ""
    return f'''        <div class="site-more">
{link}          <div class="site-more__row">
            <p>Сподобалась модель? Надішліть нам її назву у Viber</p>
            <div class="strip__actions">
              <button class="btn btn--primary" type="button" data-price="{cat}" data-brand="{esc(brand)}" data-ask-model>
                <svg class="icon" aria-hidden="true"><use href="#i-chat"/></svg>
                Viber
              </button>
              <a class="btn btn--outline" href="tel:+380969990919" data-bind="phone-href">
                <svg class="icon" aria-hidden="true"><use href="#i-phone"/></svg>
                Подзвонити
              </a>
            </div>
          </div>
        </div>
'''


def model_dialog(note):
    note = f'\n          <p class="model__note">{esc(note)}</p>' if note else ""
    return f'''  <dialog class="dialog dialog--model" id="model-dialog" aria-labelledby="model-title">
    <div class="dialog__body model">
      <button class="dialog__close" type="button" data-close aria-label="Закрити">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>
      </button>
      <div class="model__scroll" id="model-scroll">
        <div class="model__media">
          <div class="model__photo" id="model-photo"></div>{note}
        </div>
        <div class="model__info">
          <h2 class="dialog__title" id="model-title"></h2>
          <div class="model__variants" id="model-variants" role="group" aria-label="Виконання" hidden></div>
          <dl class="model__list" id="model-info"></dl>
        </div>
      </div>
      <button class="btn btn--primary model__price" id="model-price" type="button" data-price>Дізнатися ціну</button>
    </div>
  </dialog>

'''


def brand_page(brand, cards):
    p, cat = PAGES[brand], cards[0][0]["категорія"]
    cat_file, cat_name = CATEGORIES[cat]
    shell = (ROOT / cat_file).read_text(encoding="utf-8")
    top, rest = shell.split('<main id="main">\n', 1)
    bottom = rest.split("  </main>", 1)[1]
    title = f"{cat_name} {brand}"
    by_number = cards
    if p["first"]: cards = mixed(cards, p["first"])

    top = re.sub(r"<title>.*?</title>", f"<title>{esc(title)} у Рівному: салон-магазин «Зодчий»</title>", top, count=1)
    top = re.sub(r'(<meta name="description" content=")[^"]*', lambda x: x.group(1) + esc(f"{title} у салоні «Зодчий» у Рівному: {plural(len(cards))}. Замір і встановлення."), top, count=1)
    top, bottom = (t.replace(f'href="{cat_file}" aria-current="page"', f'href="{cat_file}"') for t in (top, bottom))
    for place, extra in (('  <dialog class="dialog" id="price-dialog"', model_dialog(p["photo_note"])), ('  <script src="script.js', shop_data(cards, by_number, p["first"]))):
        assert bottom.count(place) == 1
        bottom = bottom.replace(place, extra + place)

    more = f'''        <p class="shop__more"><button class="btn btn--outline" id="more" type="button" data-first="{FIRST}" hidden>Показати ще</button></p>
''' if len(cards) > FIRST else ""
    order = ""
    if p["on_order"]:
        items = "".join(f'          <li><button class="brand brand--ask" type="button" data-price="{cat}" data-product="{esc(brand)}, серія {esc(s)} (під замовлення)"><span class="brand__name">{esc(s)}</span></button></li>\n' for s in p["on_order"])
        order = f'''
    <section class="section brands" aria-labelledby="order-title">
      <div class="container">
        <h2 class="section__title" id="order-title">Є також під замовлення</h2>
        <p class="brands__note">Оберіть серію, щоб дізнатися ціну.</p>
        <ul class="brands__row">
{items}        </ul>
      </div>
    </section>
'''
    main = f'''    <!-- Сторінку створює data/build.py із data/models.csv. Зміни вносьте туди -->
    <div class="container">
      <nav class="crumbs" aria-label="Ви тут">
        <ol>
          <li><a href="index.html">Головна</a></li>
          <li><a href="{cat_file}">{cat_name}</a></li>
          <li aria-current="page">{esc(brand)}</li>
        </ol>
      </nav>
      <div class="page-head">
        <h1 id="page-title">{esc(title)}</h1>
        <p>{f'{p["lead"]} {ASK}'.strip()}</p>
      </div>
    </div>

    <section class="section shop" aria-labelledby="shop-title">
      <div class="container">
        <h2 class="sr-only" id="shop-title">Моделі {esc(brand)}</h2>
{filters(brand, by_number)}        <ul class="shop__grid">
{"".join(card_html(c, i, p["first"]) for i, c in enumerate(cards))}        </ul>
{more}{site_block(brand, cat)}      </div>
    </section>
{order}'''
    return top + '<main id="main">\n' + main + "  </main>" + bottom


def put(file, name, new):
    """Замінює у файлі все між позначками, самі позначки лишаються."""
    path = ROOT / file
    text, (a, b) = path.read_text(encoding="utf-8"), mark(name)
    assert text.count(a) == text.count(b) == 1, f"{file}: немає позначок {name}"
    path.write_text(text[:text.index(a)] + a + "\n" + new + "        " + text[text.index(b):], encoding="utf-8", newline="\n")


def main():
    cards = load()
    put("index.html", "МОДЕЛІ", home_models(cards))
    put("index.html", "ВИРОБНИКИ", home_brands(cards))
    for cat, (file, _) in CATEGORIES.items():
        path = ROOT / file
        text = path.read_text(encoding="utf-8")
        assert text.count(START) == text.count(END) == 1, f"{file}: немає позначок КАТАЛОГ"
        a, b = text.index(START), text.index(END) + len(END)
        mine = [c for c in cards if c[0]["категорія"] == cat]
        path.write_text(text[:a] + tiles(cat, mine) + text[b:], encoding="utf-8", newline="\n")
        print(f"{file}: виробників {len({c[0]['виробник'] for c in mine})}")
    for brand, p in PAGES.items():
        mine = [c for c in cards if c[0]["виробник"] == brand]
        if not mine:
            print(f'{p["file"]}: усі моделі сховано, плитки немає, стару сторінку не змінено')
            continue
        (ROOT / p["file"]).write_text(brand_page(brand, mine), encoding="utf-8", newline="\n")
        models = [m for c in mine for m in c]
        kinds = {k: sum(any(m["вид"] == k for m in c) for c in mine) for k in uniq(m["вид"] for m in models)}
        print(f'{p["file"]}: карток {len(mine)}, виконань {len(models)}, {kinds}, без фото: {[m["назва"] for m in models if not m["фото"]] or "немає"}')


if __name__ == "__main__":
    main()
