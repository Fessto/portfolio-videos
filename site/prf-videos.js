/*!
 * prf-videos.js — лента «Полезные видео» для portfoliorf.ru
 * Без зависимостей. Вставка на страницу WordPress:
 *   <div class="prf-videos" data-feed="https://portfoliorf.ru/video-data/feed.json" data-lang="ru" data-metrika="115250704"></div>
 *   <script src="https://portfoliorf.ru/video-data/prf-videos.js" defer></script>
 * Стили встроены в скрипт и ограничены классом .prf-videos (не конфликтуют с темой Divi).
 * Акцентный цвет можно переопределить: style="--prf-accent:#0C71C3"
 *
 * Состав ленты:
 *   - явные языковые вкладки «Русский» / «English» (контент не смешивается);
 *   - разделы: Обучение / Технологии / Документалистика;
 *   - категории внутри раздела: Математика, Физика, Инженерное дело, Программирование, ИИ и данные и т.д.
 *
 * Язык по умолчанию берётся из data-lang (ru/en). Если в feed.json только один язык
 * (feed.ru.json / feed.en.json), вкладки скрываются и показывается этот язык.
 */
(function () {
  'use strict';

  var STYLE_ID = 'prf-videos-style';

  var CSS = [
    '.prf-videos{--prf-card:#fff;--prf-ink:#2b2b2b;--prf-muted:#7a736c;--prf-line:#ece4da;--prf-accent:#de6561;--prf-chip:#f4ede4;font-family:"Open Sans",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;color:var(--prf-ink);line-height:1.45;font-size:15px;box-sizing:border-box;max-width:1200px;margin:0 auto}',
    '.prf-videos *,.prf-videos *::before,.prf-videos *::after{box-sizing:border-box}',
    '.prf-videos__langbar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-bottom:16px}',
    '.prf-videos__langtabs{display:inline-flex;gap:3px;background:var(--prf-chip);border:1px solid var(--prf-line);border-radius:999px;padding:4px}',
    '.prf-videos__langtab{appearance:none;-webkit-appearance:none;border:0;background:transparent;border-radius:999px;padding:9px 22px;font:inherit;font-size:13.5px;font-weight:700;line-height:1.2;color:#7a736c;cursor:pointer;transition:background .2s,color .2s;white-space:nowrap}',
    '.prf-videos__langtab:hover{color:var(--prf-ink)}',
    '.prf-videos__langtab.is-active{background:var(--prf-accent);color:#fff}',
    '.prf-videos__langtab small{font-size:11px;font-weight:700;opacity:.7;margin-left:5px}',
    '.prf-videos__bar{display:flex;flex-wrap:wrap;gap:12px 18px;align-items:center;justify-content:space-between;margin-bottom:14px}',
    '.prf-videos__group{display:flex;flex-wrap:wrap;gap:8px;align-items:center}',
    '.prf-videos__sub{display:flex;flex-wrap:wrap;gap:7px;align-items:center;margin:0 0 20px;padding:11px 14px;background:#fff;border:1px solid var(--prf-line);border-radius:12px}',
    '.prf-videos__sub[hidden]{display:none}',
    '.prf-videos__sub-label{font-size:11px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:#a39a90;margin-right:4px}',
    '.prf-videos__chip{appearance:none;-webkit-appearance:none;border:1px solid var(--prf-line);background:var(--prf-chip);color:var(--prf-ink);border-radius:999px;padding:8px 15px;font:inherit;font-size:13px;font-weight:600;line-height:1.2;cursor:pointer;transition:background .2s,border-color .2s,color .2s;white-space:nowrap}',
    '.prf-videos__chip:hover{border-color:#d8d0c7;background:#fff}',
    '.prf-videos__chip.is-active{background:var(--prf-accent);border-color:var(--prf-accent);color:#fff}',
    '.prf-videos__chip small{font-size:11px;font-weight:700;opacity:.65;margin-left:5px}',
    '.prf-videos__chip.is-active small{opacity:.85}',
    '.prf-videos__sub .prf-videos__chip{padding:6px 12px;font-size:12.5px;background:transparent}',
    '.prf-videos__sub .prf-videos__chip:hover{background:var(--prf-chip)}',
    '.prf-videos__sub .prf-videos__chip.is-active{background:var(--prf-ink);border-color:var(--prf-ink);color:#fff}',
    '.prf-videos__subs{display:flex;flex-wrap:wrap;gap:7px;align-items:center;margin:-10px 0 20px;padding:0 4px}',
    '.prf-videos__subs[hidden]{display:none}',
    '.prf-videos__subs-label{font-size:11px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:#a39a90;margin-right:4px}',
    '.prf-videos__subs .prf-videos__chip{padding:5px 12px;font-size:12px;background:transparent;border-style:dashed}',
    '.prf-videos__subs .prf-videos__chip:hover{background:var(--prf-chip);border-style:solid}',
    '.prf-videos__subs .prf-videos__chip.is-active{background:var(--prf-accent);border-color:var(--prf-accent);border-style:solid;color:#fff}',
    '.prf-videos__search{position:relative;flex:1 1 190px;min-width:170px;max-width:300px}',
    '.prf-videos__search input{width:100%;border:1px solid var(--prf-line);background:#fff;border-radius:999px;padding:9px 16px 9px 36px;font:inherit;font-size:13.5px;color:var(--prf-ink);outline:none;transition:border-color .2s;margin:0;height:auto;line-height:1.4}',
    '.prf-videos__search input:focus{border-color:var(--prf-accent)}',
    '.prf-videos__search::before{content:"";position:absolute;left:13px;top:50%;width:13px;height:13px;margin-top:-8px;border:2px solid #9a9087;border-radius:50%;pointer-events:none}',
    '.prf-videos__search::after{content:"";position:absolute;left:25px;top:50%;width:6px;height:2px;margin-top:5px;background:#9a9087;transform:rotate(45deg);pointer-events:none}',
    '.prf-videos__sort{appearance:none;-webkit-appearance:none;border:1px solid var(--prf-line);background:#fff url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'10\' height=\'6\' viewBox=\'0 0 10 6\'%3E%3Cpath d=\'M1 1l4 4 4-4\' fill=\'none\' stroke=\'%237a736c\' stroke-width=\'1.6\' stroke-linecap=\'round\'/%3E%3C/svg%3E") no-repeat right 13px center;border-radius:999px;padding:9px 32px 9px 15px;font:inherit;font-size:13px;font-weight:600;color:var(--prf-ink);cursor:pointer;height:auto;line-height:1.4;margin:0}',
    '.prf-videos__sort:focus{outline:none;border-color:var(--prf-accent)}',
    '.prf-videos__notice{display:inline-block;font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:#8a6d3b;background:#fdf3e1;border:1px solid #f3e2c2;border-radius:6px;padding:3px 8px}',
    '.prf-videos__reset{appearance:none;-webkit-appearance:none;border:0;background:none;color:var(--prf-muted);font:inherit;font-size:12px;font-weight:600;text-decoration:underline;text-underline-offset:2px;cursor:pointer;padding:6px 4px;line-height:1.3;white-space:nowrap}',
    '.prf-videos__reset:hover{color:var(--prf-accent)}',
    '.prf-videos__reset[hidden]{display:none}',
    '.prf-videos__langright{display:flex;align-items:center;gap:10px;margin-left:auto}',
    '.prf-videos__gear{appearance:none;-webkit-appearance:none;border:1px solid var(--prf-line);background:#fff;color:var(--prf-ink);border-radius:999px;padding:9px 16px;font:inherit;font-size:13px;font-weight:600;line-height:1.2;cursor:pointer;white-space:nowrap;transition:border-color .2s,color .2s}',
    '.prf-videos__gear:hover,.prf-videos__gear[aria-expanded="true"]{border-color:var(--prf-accent);color:var(--prf-accent)}',
    '.prf-videos__panel{background:#fff;border:1px solid var(--prf-line);border-radius:14px;padding:18px 20px;margin:0 0 18px;box-shadow:0 6px 24px rgba(43,43,43,.06);display:grid;gap:15px}',
    '.prf-videos__panel[hidden]{display:none}',
    '.prf-videos__panel-title{font-size:15px;font-weight:700;color:var(--prf-ink);margin:0}',
    '.prf-videos__field{display:grid;gap:7px}',
    '.prf-videos__field-title{font-size:11px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:#8a8178}',
    '.prf-videos__checks{display:flex;flex-wrap:wrap;gap:7px 14px}',
    '.prf-videos__check{display:inline-flex;align-items:center;gap:6px;font-size:13.5px;color:var(--prf-ink);cursor:pointer;line-height:1.35}',
    '.prf-videos__check input{width:15px;height:15px;margin:0;accent-color:var(--prf-accent);cursor:pointer}',
    '.prf-videos__panel-select{max-width:320px}',
    '.prf-videos__actions{display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding-top:2px}',
    '.prf-videos__btn{appearance:none;-webkit-appearance:none;border:1px solid var(--prf-accent);background:var(--prf-accent);color:#fff;border-radius:999px;padding:10px 24px;font:inherit;font-size:13px;font-weight:700;line-height:1.2;cursor:pointer;transition:background .2s,border-color .2s}',
    '.prf-videos__btn:hover{background:#c9504c;border-color:#c9504c}',
    '.prf-videos__btn[disabled]{opacity:.6;cursor:default}',
    '.prf-videos__btn--ghost{background:#fff;border-color:var(--prf-line);color:var(--prf-ink)}',
    '.prf-videos__btn--ghost:hover{border-color:var(--prf-accent);color:var(--prf-accent);background:#fff}',
    '.prf-videos__msg{font-size:12.5px;color:var(--prf-muted)}',
    '.prf-videos__hint{font-size:12.5px;color:var(--prf-muted);line-height:1.5}',
    '.prf-videos__file{font:inherit;font-size:12.5px;color:var(--prf-ink);max-width:100%}',
    '.prf-videos__grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:20px}',
    '.prf-videos__card{display:flex;flex-direction:column;background:var(--prf-card);border:1px solid var(--prf-line);border-radius:14px;overflow:hidden;text-decoration:none;color:inherit;box-shadow:0 2px 10px rgba(43,43,43,.04);transition:transform .2s ease,box-shadow .2s ease;min-width:0}',
    '.prf-videos__card:hover,.prf-videos__card:focus-visible{transform:translateY(-3px);box-shadow:0 14px 30px rgba(43,43,43,.13);color:inherit;text-decoration:none}',
    '.prf-videos__card:focus-visible{outline:2px solid var(--prf-accent);outline-offset:2px}',
    '.prf-videos__thumb{position:relative;aspect-ratio:16/9;background:#e9e2d8;overflow:hidden}',
    '.prf-videos__thumb img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block;transition:transform .35s ease;border:0;border-radius:0;margin:0}',
    '.prf-videos__card:hover .prf-videos__thumb img{transform:scale(1.045)}',
    '.prf-videos__thumb.is-missing{background:linear-gradient(135deg,#2f2f33 0%,#4b4b52 55%,#de6561 140%)}',
    '.prf-videos__thumb.is-missing img{display:none}',
    '.prf-videos__thumb.is-missing::before{content:"";position:absolute;left:50%;top:50%;width:54px;height:54px;margin:-27px 0 0 -27px;border-radius:50%;background:rgba(255,255,255,.16);border:2px solid rgba(255,255,255,.75)}',
    '.prf-videos__thumb.is-missing::after{content:"";position:absolute;left:50%;top:50%;margin:-9px 0 0 -5px;border-style:solid;border-width:9px 0 9px 15px;border-color:transparent transparent transparent #fff}',
    '.prf-videos__topic{position:absolute;left:10px;top:10px;z-index:1;background:rgba(255,255,255,.94);color:#2b2b2b;font-size:10.5px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;padding:4px 8px;border-radius:6px;line-height:1.2;max-width:calc(100% - 20px);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.prf-videos__dur{position:absolute;right:10px;bottom:10px;z-index:1;background:rgba(20,20,20,.84);color:#fff;font-size:12px;font-weight:600;padding:3px 7px;border-radius:6px;font-variant-numeric:tabular-nums;line-height:1.2}',
    '.prf-videos__body{padding:14px 16px 15px;display:flex;flex-direction:column;gap:9px;flex:1;min-width:0}',
    '.prf-videos .prf-videos__title{margin:0!important;padding:0!important;border:0!important;background:none!important;font-family:inherit!important;font-size:15px!important;font-weight:700!important;letter-spacing:normal!important;text-transform:none!important;line-height:1.36!important;color:var(--prf-ink)!important;display:-webkit-box!important;-webkit-line-clamp:2!important;-webkit-box-orient:vertical!important;overflow:hidden!important;text-overflow:ellipsis;min-height:2.72em;max-height:2.72em;text-decoration:none!important}',
    '.prf-videos__meta{margin:auto 0 0;display:flex;flex-wrap:wrap;align-items:center;gap:4px 7px;font-size:12.5px;color:var(--prf-muted);line-height:1.35}',
    '.prf-videos__channel{font-weight:600;color:#4a4a4a;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.prf-videos__dot{width:3px;height:3px;border-radius:50%;background:#c5bcb1;flex:0 0 auto}',
    '.prf-videos__more{display:flex;justify-content:center;margin-top:24px}',
    '.prf-videos__more button{appearance:none;-webkit-appearance:none;border:1px solid var(--prf-line);background:#fff;border-radius:999px;padding:11px 28px;font:inherit;font-weight:700;font-size:13px;letter-spacing:.02em;cursor:pointer;color:var(--prf-ink);transition:border-color .2s,color .2s}',
    '.prf-videos__more button:hover{border-color:var(--prf-accent);color:var(--prf-accent)}',
    '.prf-videos__state{padding:36px 18px;text-align:center;color:var(--prf-muted);font-size:14px;border:1px dashed var(--prf-line);border-radius:14px;background:#fff}',
    '@media (max-width:560px){.prf-videos__grid{grid-template-columns:1fr;gap:16px}.prf-videos__bar{align-items:stretch}.prf-videos__bar>.prf-videos__group:last-child{width:100%}.prf-videos__search{max-width:none;flex-basis:100%}.prf-videos__sub{padding:10px 12px}.prf-videos__langtabs{width:100%}.prf-videos__langtab{flex:1 1 0;padding:9px 10px}}'
  ].join('\n');

  var GROUP_LABEL = {
    ru: { edu: 'Обучение', tech: 'Технологии', doc: 'Документалистика', my: 'Мои подписки' },
    en: { edu: 'Learning', tech: 'Technology', doc: 'Documentaries', my: 'My subscriptions' }
  };

  var CAT_LABEL = {
    ru: {
      math: 'Математика',
      physics: 'Физика',
      chemistry: 'Химия',
      biology: 'Биология и медицина',
      engineering: 'Инженерное дело',
      history: 'История',
      economics: 'Экономика',
      humanities: 'Гуманитарные науки',
      science: 'Наука',
      courses: 'Курсы и лекции',
      programming: 'Программирование',
      ai: 'ИИ и данные',
      bim: 'BIM и САПР',
      electronics: 'Электроника и железо',
      'doc-science': 'Наука и технологии',
      'doc-history': 'История и общество',
      'doc-nature': 'Природа'
    },
    en: {
      math: 'Math',
      physics: 'Physics',
      chemistry: 'Chemistry',
      biology: 'Biology & Medicine',
      engineering: 'Engineering',
      history: 'History',
      economics: 'Economics',
      humanities: 'Humanities',
      science: 'Science',
      courses: 'Courses & Lectures',
      programming: 'Programming',
      ai: 'AI & Data',
      bim: 'BIM & CAD',
      electronics: 'Electronics & Hardware',
      'doc-science': 'Science & Tech',
      'doc-history': 'History & Society',
      'doc-nature': 'Nature'
    }
  };

  // подкатегории (третий уровень) — сейчас используются в категории «Наука»
  var SUB_LABEL = {
    ru: {
      space: 'Космос и астрономия',
      physics: 'Физика',
      chemistry: 'Химия',
      biology: 'Биология',
      psychology: 'Психология и мозг',
      earth: 'Земля и климат',
      general: 'Разное о науке'
    },
    en: {
      space: 'Space & Astronomy',
      physics: 'Physics',
      chemistry: 'Chemistry',
      biology: 'Biology',
      psychology: 'Psychology & Brain',
      earth: 'Earth & Climate',
      general: 'General Science'
    }
  };
  var SUB_ORDER = ['space', 'physics', 'chemistry', 'biology', 'psychology', 'earth', 'general'];

  var LANG_LABEL = {
    ru: 'Русский',
    en: 'English'
  };

  var I18N = {
    ru: {
      locale: 'ru-RU',
      all: 'Все',
      allCats: 'Все темы',
      catsLabel: 'Категории',
      subsLabel: 'Подкатегории',
      allSubs: 'Все',
      resetClicks: 'Сбросить клики',
      resetClicksTitle: 'Сбросить отметки о кликах — просмотренные ролики вернутся в ленту',
      settings: 'Настройки',
      settingsTitle: 'Личные настройки ленты',
      save: 'Сохранить',
      saving: 'Сохраняю…',
      saved: 'Сохранено — обновляю страницу…',
      saveError: 'Не удалось сохранить. Попробуйте ещё раз.',
      resetSettings: 'Сбросить настройки',
      optLang: 'Язык ленты по умолчанию',
      optLangAuto: 'Как на странице',
      optSort: 'Сортировка по умолчанию',
      optClicked: 'Кликнутые ролики',
      optClickedEnd: 'В конец очереди',
      optClickedHide: 'Скрывать из ленты',
      optHideGroups: 'Скрывать разделы',
      optHideCats: 'Скрывать категории',
      optHideSubs: 'Скрывать подкатегории',
      importTitle: 'Подписки YouTube',
      importHint: 'Импорт из Google Takeout: файл subscriptions.csv (или любой текст со ссылками/ID каналов UC…).',
      importBtn: 'Загрузить подписки',
      importClear: 'Очистить подписки',
      importNoFile: 'Сначала выберите файл subscriptions.csv',
      importing: 'Загружаю…',
      imported: function (n) { return 'Загружено каналов: ' + n + '. Они появятся в разделе «Мои подписки» после ближайшей сборки (до 1 часа).'; },
      importCount: function (n) { return 'Каналов в аккаунте: ' + n; },
      importNone: 'Подписки пока не загружены',
      importClearDone: 'Подписки из аккаунта удалены',
      importError: 'Ошибка: ',
      sortScore: 'Рекомендуемые',
      sortNew: 'Сначала новые',
      sortTop: 'Сначала популярные',
      search: 'Поиск: тема, канал, слово…',
      moreN: function (n) { return 'Показать ещё (' + n + ')'; },
      views: 'просм.',
      empty: 'Ничего не найдено. Измени запрос или сбрось фильтры.',
      error: 'Не удалось загрузить ленту. Обнови страницу чуть позже.',
      loading: 'Загружаю подборку…',
      demo: 'Демо-данные',
      ariaTopics: 'Разделы',
      ariaCats: 'Категории',
      ariaLangs: 'Язык ленты',
      ariaSort: 'Сортировка'
    },
    en: {
      locale: 'en-US',
      all: 'All',
      allCats: 'All topics',
      catsLabel: 'Topics',
      subsLabel: 'Subtopics',
      allSubs: 'All',
      resetClicks: 'Reset clicks',
      resetClicksTitle: 'Reset click marks — clicked videos return to the feed',
      settings: 'Settings',
      settingsTitle: 'Personal feed settings',
      save: 'Save',
      saving: 'Saving…',
      saved: 'Saved — reloading…',
      saveError: 'Could not save. Please try again.',
      resetSettings: 'Reset settings',
      optLang: 'Default feed language',
      optLangAuto: 'Same as page',
      optSort: 'Default sorting',
      optClicked: 'Clicked videos',
      optClickedEnd: 'Move to the end of the queue',
      optClickedHide: 'Hide from the feed',
      optHideGroups: 'Hide sections',
      optHideCats: 'Hide categories',
      optHideSubs: 'Hide subtopics',
      importTitle: 'YouTube subscriptions',
      importHint: 'Import from Google Takeout: subscriptions.csv (or any text with channel links/IDs UC…).',
      importBtn: 'Upload subscriptions',
      importClear: 'Clear subscriptions',
      importNoFile: 'Choose subscriptions.csv first',
      importing: 'Uploading…',
      imported: function (n) { return 'Channels uploaded: ' + n + '. They will appear in «My subscriptions» after the next feed build (within an hour).'; },
      importCount: function (n) { return 'Channels in account: ' + n; },
      importNone: 'No subscriptions imported yet',
      importClearDone: 'Subscriptions removed from account',
      importError: 'Error: ',
      sortScore: 'Recommended',
      sortNew: 'Newest first',
      sortTop: 'Most viewed',
      search: 'Search: topic, channel, word…',
      moreN: function (n) { return 'Show more (' + n + ')'; },
      views: 'views',
      empty: 'Nothing found. Change the query or reset filters.',
      error: 'Could not load the feed. Please refresh the page later.',
      loading: 'Loading…',
      demo: 'Demo data',
      ariaTopics: 'Sections',
      ariaCats: 'Topics',
      ariaLangs: 'Feed language',
      ariaSort: 'Sort'
    }
  };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function fmtDuration(sec) {
    sec = Math.max(0, Math.round(Number(sec) || 0));
    var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    var mm = h ? String(m).padStart(2, '0') : String(m);
    return (h ? h + ':' : '') + mm + ':' + String(s).padStart(2, '0');
  }

  function fmtViews(n, locale) {
    try {
      return new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 }).format(n);
    } catch (e) {
      return String(n);
    }
  }

  function fmtDate(iso, locale) {
    var ts = Date.parse(iso);
    if (!ts) return '';
    var diff = ts - Date.now();
    var abs = Math.abs(diff);
    var DAY = 86400000;
    try {
      if (abs > 60 * DAY) {
        return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(ts));
      }
      var rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
      if (abs >= DAY) return rtf.format(Math.round(diff / DAY), 'day');
      if (abs >= 3600000) return rtf.format(Math.round(diff / 3600000), 'hour');
      return rtf.format(Math.round(diff / 60000), 'minute');
    } catch (e) {
      return new Date(ts).toLocaleDateString();
    }
  }

  function injectCss() {
    if (document.getElementById(STYLE_ID)) return;
    var st = document.createElement('style');
    st.id = STYLE_ID;
    st.textContent = CSS;
    document.head.appendChild(st);
  }

  function normalize(input) {
    return String(input || '')
      .toLowerCase()
      .replace(/ё/g, 'е')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function init(el) {
    if (!el || el.getAttribute('data-prf-init') === '1') return;
    el.setAttribute('data-prf-init', '1');
    injectCss();

    var pageLang = (el.getAttribute('data-lang') || document.documentElement.lang || 'ru').toLowerCase();
    var isEn = pageLang.indexOf('en') === 0;
    var L = isEn ? I18N.en : I18N.ru;
    var feedUrl = el.getAttribute('data-feed') || '';
    var initialLimit = Math.max(3, parseInt(el.getAttribute('data-limit') || '12', 10) || 12);
    var metrikaId = el.getAttribute('data-metrika') || '';
    // зарегистрированный пользователь WP: плагин PRF Videos Account печатает nonce и rest-базу
    var ACCOUNT = (window.PRF_VIDEOS_ME && window.PRF_VIDEOS_ME.loggedIn && window.PRF_VIDEOS_ME.nonce && window.PRF_VIDEOS_ME.rest) ? window.PRF_VIDEOS_ME : null;

    // кликнутые ролики запоминаются в браузере и уходят в конец очереди
    var CLICK_KEY = 'prf-videos:clicked:v1';
    var clicked = {};
    try {
      var saved = JSON.parse(localStorage.getItem(CLICK_KEY) || '[]');
      if (Array.isArray(saved)) saved.forEach(function (x) { if (typeof x === 'string' && x) clicked[x] = 1; });
    } catch (e) { /* приватный режим / localStorage недоступен */ }
    function persistClicked() {
      try {
        var ids = Object.keys(clicked);
        if (ids.length > 800) { ids = ids.slice(ids.length - 800); clicked = {}; ids.forEach(function (x) { clicked[x] = 1; }); }
        localStorage.setItem(CLICK_KEY, JSON.stringify(ids));
      } catch (e) { /* ignore */ }
    }

    el.classList.add('prf-videos');
    el.innerHTML = '<div class="prf-videos__state">' + esc(L.loading) + '</div>';

    function fail() {
      el.innerHTML = '<div class="prf-videos__state">' + esc(L.error) + '</div>';
    }

    // data-feed может содержать несколько URL через запятую/пробел — пробуем по очереди (резервный CDN)
    var feedUrls = feedUrl.split(/[\s,]+/).filter(Boolean);
    var feedPromise;
    if (feedUrls[0] === 'inline' && window.PRF_FEED) {
      feedPromise = Promise.resolve(window.PRF_FEED);
    } else if (feedUrls.length) {
      feedPromise = (function tryNext(list) {
        if (!list.length) return Promise.reject(new Error('feed unavailable'));
        return fetch(list[0], { cache: 'no-store' }).then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.json();
        }).catch(function () { return tryNext(list.slice(1)); });
      })(feedUrls);
    } else {
      fail();
      return;
    }

    // для залогиненных параллельно тянем личные настройки и историю кликов
    var mePromise = ACCOUNT
      ? fetch(String(ACCOUNT.rest) + 'me?t=' + Date.now(), { credentials: 'same-origin', cache: 'no-store', headers: { 'X-WP-Nonce': ACCOUNT.nonce } })
          .then(function (r) { return r.ok ? r.json() : null; })
          .catch(function () { return null; })
      : Promise.resolve(null);

    Promise.all([feedPromise, mePromise]).then(function (res) {
      var feed = res[0], me = res[1];
      var items = (feed && Array.isArray(feed.items) ? feed.items : []).filter(function (it) {
        return it && it.id && it.title;
      }).map(function (it) {
        var cats = Array.isArray(it.cats) && it.cats.length ? it.cats.slice() : (it.cat ? [it.cat] : []);
        var subs = Array.isArray(it.subs) ? it.subs.slice() : [];
        var lang = String(it.lang || '').toLowerCase().slice(0, 2) || 'en';
        return { id: it.id, title: it.title, channel: it.channel, channelId: it.channelId || '', lang: lang, topic: it.topic, cats: cats, subs: subs,
          duration: it.duration, published: it.published, views: it.views, likes: it.likes, score: it.score,
          thumb: it.thumb, url: it.url, desc: it.desc };
      });
      if (!items.length) {
        el.innerHTML = '<div class="prf-videos__state">' + esc(L.empty) + '</div>';
        return;
      }

      // ---- персональные настройки зарегистрированного пользователя ----
      var settings = { lang: '', sort: 'new', clickedMode: 'end', hideGroups: [], hideCats: [], hideSubs: [] };
      if (ACCOUNT && me) {
        if (me.settings && typeof me.settings === 'object') {
          if (me.settings.lang === 'ru' || me.settings.lang === 'en') settings.lang = me.settings.lang;
          if (me.settings.sort === 'new' || me.settings.sort === 'score' || me.settings.sort === 'top') settings.sort = me.settings.sort;
          if (me.settings.clickedMode === 'hide' || me.settings.clickedMode === 'end') settings.clickedMode = me.settings.clickedMode;
          settings.hideGroups = Array.isArray(me.settings.hideGroups) ? me.settings.hideGroups.slice() : [];
          settings.hideCats = Array.isArray(me.settings.hideCats) ? me.settings.hideCats.slice() : [];
          settings.hideSubs = Array.isArray(me.settings.hideSubs) ? me.settings.hideSubs.slice() : [];
        }
        if (Array.isArray(me.clicked)) {
          clicked = {};
          me.clicked.forEach(function (id) { if (typeof id === 'string' && id) clicked[id] = 1; });
          persistClicked();
        }
      }
      function inList(arr, v) { return arr.indexOf(v) !== -1; }

      // подписки пользователя (импорт subscriptions.csv): channelId → 1
      var subscribed = {};
      if (ACCOUNT && me && Array.isArray(me.subscriptions)) {
        me.subscriptions.forEach(function (id) { if (typeof id === 'string' && id) subscribed[id] = 1; });
      }
      var subsCount = Object.keys(subscribed).length;

      // ролики из общего пула подписок (topic 'my') показываем только тем, кто на них подписан
      items = items.filter(function (it) {
        return it.topic !== 'my' || (it.channelId && subscribed[it.channelId]);
      });

      // полный набор разделов/категорий/подкатегорий (до скрытия) — для панели настроек
      var allGroups = [], allCats = [], allSubs = [];
      items.forEach(function (it) {
        if (it.topic !== 'my' && allGroups.indexOf(it.topic) === -1) allGroups.push(it.topic);
        it.cats.forEach(function (c) { if (allCats.indexOf(c) === -1) allCats.push(c); });
        it.subs.forEach(function (s) { if (allSubs.indexOf(s) === -1) allSubs.push(s); });
      });

      // скрытые разделы / категории / подкатегории
      items = items.filter(function (it) {
        if (inList(settings.hideGroups, it.topic)) return false;
        if (it.cats.length && it.cats.every(function (c) { return inList(settings.hideCats, c); })) return false;
        if (it.subs.length && it.subs.every(function (s) { return inList(settings.hideSubs, s); })) return false;
        return true;
      });
      if (!items.length) {
        el.innerHTML = '<div class="prf-videos__state">' + esc(L.empty) + '</div>';
        return;
      }

      var groupOrder = ['edu', 'tech', 'doc'];
      var catOrder = ['math', 'physics', 'chemistry', 'biology', 'engineering', 'history', 'economics', 'humanities', 'science', 'courses',
        'programming', 'ai', 'bim', 'electronics', 'doc-science', 'doc-history', 'doc-nature'];
      var langOrder = ['ru', 'en'];

      // доступные языки ленты
      var langs = [];
      langOrder.forEach(function (l) { if (items.some(function (it) { return it.lang === l; })) langs.push(l); });
      items.forEach(function (it) { if (langs.indexOf(it.lang) === -1) langs.push(it.lang); });

      // интерфейс — на языке страницы (data-lang / lang у <html>)
      var page2 = pageLang.slice(0, 2);
      var uiLang = page2 === 'en' ? 'en' : 'ru';
      // активная вкладка: язык из личных настроек, иначе язык страницы (если есть в ленте)
      var defaultLang = langs.indexOf(page2) !== -1 ? page2 : langs[0];
      if (ACCOUNT && settings.lang && langs.indexOf(settings.lang) !== -1) defaultLang = settings.lang;
      var GL = GROUP_LABEL[uiLang] || GROUP_LABEL.ru;
      var CL = CAT_LABEL[uiLang] || CAT_LABEL.ru;
      var LL = LANG_LABEL;
      var T = I18N[uiLang] || I18N.ru;

      var groupLabel = function (g) { return GL[g] || g; };
      var catLabel = function (c) { return CL[c] || c; };
      var langLabel = function (l) { return LL[l] || l.toUpperCase(); };

      function countBy(arr, pred) {
        var n = 0;
        for (var i = 0; i < arr.length; i++) if (!pred || pred(arr[i])) n++;
        return n;
      }
      function groupsIn(lang) {
        var present = {};
        items.forEach(function (it) {
          if (it.lang !== lang || it.topic === 'my') return;
          present[it.topic] = (present[it.topic] || 0) + 1;
        });
        var out = groupOrder.filter(function (g) { return present[g]; });
        Object.keys(present).forEach(function (g) { if (out.indexOf(g) === -1 && g) out.push(g); });
        return out;
      }
      function mySubsCount(lang) {
        if (!subsCount) return 0;
        return countBy(items, function (it) { return it.lang === lang && it.channelId && subscribed[it.channelId]; });
      }
      function catsInGroup(lang, group) {
        var present = {};
        items.forEach(function (it) {
          if (it.lang !== lang || it.topic !== group) return;
          it.cats.forEach(function (c) { if (!inList(settings.hideCats, c)) present[c] = (present[c] || 0) + 1; });
        });
        var out = catOrder.filter(function (c) { return present[c]; });
        Object.keys(present).forEach(function (c) { if (out.indexOf(c) === -1) out.push(c); });
        return out.map(function (c) { return { id: c, count: present[c] }; });
      }

      var SL = SUB_LABEL[uiLang] || SUB_LABEL.ru;
      var subLabel = function (s) { return SL[s] || s; };

      // поисковый индекс (название + канал + описание + раздел + категории + подкатегории)
      items.forEach(function (it) {
        var parts = [it.title || '', it.channel || '', it.desc || '', groupLabel(it.topic), groupLabel(it.topic)];
        it.cats.forEach(function (c) { parts.push(catLabel(c), c); });
        it.subs.forEach(function (s) { parts.push(subLabel(s), s); });
        it._hay = normalize(parts.join(' '));
      });

      var state = {
        lang: defaultLang,
        group: 'all',
        cat: 'all',
        sub: 'all',
        q: '',
        sort: (ACCOUNT && settings.sort) || 'new', // по умолчанию — сначала свежие (по дате публикации)
        limit: initialLimit
      };

      // ---------- каркас ----------
      var langBar = document.createElement('div');
      langBar.className = 'prf-videos__langbar';
      var langTabs = document.createElement('div');
      langTabs.className = 'prf-videos__langtabs';
      langTabs.setAttribute('role', 'tablist');
      langTabs.setAttribute('aria-label', T.ariaLangs);

      langBar.appendChild(langTabs);

      var langRight = document.createElement('div');
      langRight.className = 'prf-videos__langright';
      if (feed.demo) {
        var demoBadge = document.createElement('span');
        demoBadge.className = 'prf-videos__notice';
        demoBadge.textContent = T.demo;
        langRight.appendChild(demoBadge);
      }
      var gearBtn = null;
      if (ACCOUNT) {
        gearBtn = document.createElement('button');
        gearBtn.type = 'button';
        gearBtn.className = 'prf-videos__gear';
        gearBtn.setAttribute('aria-expanded', 'false');
        gearBtn.textContent = T.settings;
        gearBtn.addEventListener('click', function () { togglePanel(); });
        langRight.appendChild(gearBtn);
      }
      if (langRight.firstChild) langBar.appendChild(langRight);
      langBar.style.display = (langs.length > 1 || langRight.firstChild) ? '' : 'none';

      var panel = document.createElement('div');
      panel.className = 'prf-videos__panel';
      panel.hidden = true;

      var bar = document.createElement('div');
      bar.className = 'prf-videos__bar';

      var groupWrap = document.createElement('div');
      groupWrap.className = 'prf-videos__group';
      groupWrap.setAttribute('role', 'group');
      groupWrap.setAttribute('aria-label', T.ariaTopics);

      var rightGroup = document.createElement('div');
      rightGroup.className = 'prf-videos__group';

      var searchWrap = document.createElement('label');
      searchWrap.className = 'prf-videos__search';
      var searchInput = document.createElement('input');
      searchInput.type = 'search';
      searchInput.placeholder = T.search;
      searchInput.setAttribute('aria-label', T.search);
      searchWrap.appendChild(searchInput);

      var sortSel = document.createElement('select');
      sortSel.className = 'prf-videos__sort';
      sortSel.setAttribute('aria-label', T.ariaSort);
      [['new', T.sortNew], ['score', T.sortScore], ['top', T.sortTop]].forEach(function (p) {
        var o = document.createElement('option');
        o.value = p[0];
        o.textContent = p[1];
        sortSel.appendChild(o);
      });
      sortSel.value = state.sort;

      var resetBtn = document.createElement('button');
      resetBtn.type = 'button';
      resetBtn.className = 'prf-videos__reset';
      resetBtn.title = T.resetClicksTitle;
      resetBtn.textContent = T.resetClicks;
      resetBtn.hidden = true;
      resetBtn.addEventListener('click', function () {
        clicked = {};
        persistClicked();
        if (ACCOUNT) {
          try {
            fetch(String(ACCOUNT.rest) + 'clicked', { method: 'POST', credentials: 'same-origin', keepalive: true,
              headers: { 'X-WP-Nonce': ACCOUNT.nonce, 'Content-Type': 'application/json' },
              body: JSON.stringify({ clear: true }) }).catch(function () {});
          } catch (e) { /* ignore */ }
        }
        resetBtn.hidden = true;
        render();
      });

      rightGroup.appendChild(searchWrap);
      rightGroup.appendChild(sortSel);
      rightGroup.appendChild(resetBtn);

      bar.appendChild(groupWrap);
      bar.appendChild(rightGroup);

      var sub = document.createElement('div');
      sub.className = 'prf-videos__sub';
      sub.setAttribute('role', 'group');
      sub.setAttribute('aria-label', T.ariaCats);
      sub.hidden = true;

      var subsRow = document.createElement('div');
      subsRow.className = 'prf-videos__subs';
      subsRow.setAttribute('role', 'group');
      subsRow.setAttribute('aria-label', T.subsLabel);
      subsRow.hidden = true;

      var grid = document.createElement('div');
      grid.className = 'prf-videos__grid';

      var moreWrap = document.createElement('div');
      moreWrap.className = 'prf-videos__more';
      var moreBtn = document.createElement('button');
      moreBtn.type = 'button';
      moreWrap.appendChild(moreBtn);

      el.innerHTML = '';
      el.appendChild(langBar);
      el.appendChild(panel);
      el.appendChild(bar);
      el.appendChild(sub);
      el.appendChild(subsRow);
      el.appendChild(grid);
      el.appendChild(moreWrap);

      // ---------- языковые вкладки ----------
      var langTabEls = [];
      langs.forEach(function (l) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'prf-videos__langtab';
        b.setAttribute('role', 'tab');
        b.setAttribute('data-value', l);
        b.innerHTML = esc(langLabel(l)) + '<small>' + countBy(items, function (it) { return it.lang === l; }) + '</small>';
        b.addEventListener('click', function () { setLang(l); });
        langTabEls.push(b);
        langTabs.appendChild(b);
      });

      function setLang(l) {
        state.lang = l;
        state.group = 'all';
        state.cat = 'all';
        state.sub = 'all';
        state.q = '';
        state.limit = initialLimit;
        if (searchInput.value) searchInput.value = '';
        langTabEls.forEach(function (b) {
          var on = b.getAttribute('data-value') === l;
          b.classList.toggle('is-active', on);
          b.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        renderGroups();
        renderSub();
        renderSubs();
        render();
      }

      // ---------- чипы разделов ----------
      function makeChip(label, value, count, onClick) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'prf-videos__chip';
        b.setAttribute('data-value', value);
        b.innerHTML = esc(label) + (count != null ? '<small>' + count + '</small>' : '');
        b.addEventListener('click', onClick);
        return b;
      }

      var groupChips = [];
      function renderGroups() {
        var total = countBy(items, function (it) { return it.lang === state.lang; });
        groupWrap.innerHTML = '';
        groupChips = [];
        groupChips.push(makeChip(T.all, 'all', total, function () { setGroup('all'); }));
        var myCount = mySubsCount(state.lang);
        if (myCount > 0) {
          groupChips.push(makeChip(groupLabel('my'), 'my', myCount, function () { setGroup('my'); }));
        }
        groupsIn(state.lang).forEach(function (g) {
          var n = countBy(items, function (it) { return it.lang === state.lang && it.topic === g; });
          groupChips.push(makeChip(groupLabel(g), g, n, function () { setGroup(g); }));
        });
        groupChips.forEach(function (c) { groupWrap.appendChild(c); });
        syncGroupChips();
      }
      function syncGroupChips() {
        groupChips.forEach(function (c) {
          c.classList.toggle('is-active', c.getAttribute('data-value') === state.group);
        });
      }
      function setGroup(g) {
        state.group = g;
        state.cat = 'all';
        state.sub = 'all';
        state.limit = initialLimit;
        syncGroupChips();
        renderSub();
        renderSubs();
        render();
      }

      // ---------- чипы категорий ----------
      function setCat(c) {
        state.cat = c;
        state.sub = 'all';
        state.limit = initialLimit;
        Array.prototype.forEach.call(sub.querySelectorAll('.prf-videos__chip'), function (b) {
          b.classList.toggle('is-active', b.getAttribute('data-value') === c);
        });
        renderSubs();
        render();
      }

      // ---------- подкатегории (например, «Наука» → Космос, Психология и мозг…) ----------
      function setSub(s) {
        state.sub = s;
        state.limit = initialLimit;
        Array.prototype.forEach.call(subsRow.querySelectorAll('.prf-videos__chip'), function (b) {
          b.classList.toggle('is-active', b.getAttribute('data-value') === s);
        });
        render();
      }

      function subsInCat() {
        var present = {};
        items.forEach(function (it) {
          if (it.lang !== state.lang || it.topic !== state.group) return;
          if (it.cats.indexOf(state.cat) === -1) return;
          it.subs.forEach(function (s) { if (!inList(settings.hideSubs, s)) present[s] = (present[s] || 0) + 1; });
        });
        var out = SUB_ORDER.filter(function (s) { return present[s]; });
        Object.keys(present).forEach(function (s) { if (out.indexOf(s) === -1) out.push(s); });
        return out.map(function (s) { return { id: s, count: present[s] }; });
      }

      function renderSubs() {
        subsRow.innerHTML = '';
        if (state.cat === 'all' || state.group === 'all' || state.group === 'my') { subsRow.hidden = true; return; }
        var subs = subsInCat();
        if (!subs.length) { subsRow.hidden = true; return; }
        subsRow.hidden = false;
        var totalInCat = countBy(items, function (it) {
          return it.lang === state.lang && it.topic === state.group && it.cats.indexOf(state.cat) !== -1;
        });

        var lbl = document.createElement('span');
        lbl.className = 'prf-videos__subs-label';
        lbl.textContent = T.subsLabel;
        subsRow.appendChild(lbl);

        subsRow.appendChild(makeChip(T.allSubs, 'all', totalInCat, function () { setSub('all'); }));
        subs.forEach(function (s) {
          subsRow.appendChild(makeChip(subLabel(s.id), s.id, s.count, function () { setSub(s.id); }));
        });
        Array.prototype.forEach.call(subsRow.querySelectorAll('.prf-videos__chip'), function (b) {
          b.classList.toggle('is-active', b.getAttribute('data-value') === state.sub);
        });
      }
      function renderSub() {
        sub.innerHTML = '';
        if (state.group === 'all' || state.group === 'my') { sub.hidden = true; return; }
        var cats = catsInGroup(state.lang, state.group);
        if (!cats.length) { sub.hidden = true; return; }
        sub.hidden = false;
        var totalInGroup = countBy(items, function (it) { return it.lang === state.lang && it.topic === state.group; });

        var lbl = document.createElement('span');
        lbl.className = 'prf-videos__sub-label';
        lbl.textContent = T.catsLabel;
        sub.appendChild(lbl);

        sub.appendChild(makeChip(T.allCats, 'all', totalInGroup, function () { setCat('all'); }));
        cats.forEach(function (c) {
          sub.appendChild(makeChip(catLabel(c.id), c.id, c.count, function () { setCat(c.id); }));
        });
        Array.prototype.forEach.call(sub.querySelectorAll('.prf-videos__chip'), function (b) {
          b.classList.toggle('is-active', b.getAttribute('data-value') === state.cat);
        });
      }

      // ---------- поиск / сортировка / ещё ----------
      var searchTimer = null;
      searchInput.addEventListener('input', function () {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(function () {
          state.q = normalize(searchInput.value);
          state.limit = initialLimit;
          render();
        }, 140);
      });
      sortSel.addEventListener('change', function () {
        state.sort = sortSel.value;
        state.limit = initialLimit;
        render();
      });
      moreBtn.addEventListener('click', function () {
        state.limit += initialLimit;
        render();
      });

      // ---------- карточки ----------
      function badgeLabel(it) {
        if (it.cats.length) {
          var vis = it.cats.filter(function (c) { return !inList(settings.hideCats, c); })[0] || it.cats[0];
          return catLabel(vis);
        }
        return groupLabel(it.topic);
      }

      function cardHtml(it) {
        var hasThumb = !!it.thumb;
        var meta = [];
        meta.push('<span class="prf-videos__channel">' + esc(it.channel || '') + '</span>');
        if (it.views != null) {
          meta.push('<span class="prf-videos__dot"></span><span>' + esc(fmtViews(it.views, T.locale)) + ' ' + esc(T.views) + '</span>');
        }
        var dt = fmtDate(it.published, T.locale);
        if (dt) meta.push('<span class="prf-videos__dot"></span><span>' + esc(dt) + '</span>');
        var url = it.url || ('https://www.youtube.com/watch?v=' + encodeURIComponent(it.id));
        return (
          '<a class="prf-videos__card" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer nofollow" data-id="' + esc(it.id) + '">' +
            '<div class="prf-videos__thumb' + (hasThumb ? '' : ' is-missing') + '">' +
              (hasThumb ? '<img src="' + esc(it.thumb) + '" alt="" loading="lazy" decoding="async">' : '') +
              '<span class="prf-videos__topic">' + esc(badgeLabel(it)) + '</span>' +
              (it.duration ? '<span class="prf-videos__dur">' + esc(fmtDuration(it.duration)) + '</span>' : '') +
            '</div>' +
            '<div class="prf-videos__body">' +
              '<h3 class="prf-videos__title">' + esc(it.title) + '</h3>' +
              '<div class="prf-videos__meta">' + meta.join('') + '</div>' +
            '</div>' +
          '</a>'
        );
      }

      function matches(it) {
        if (it.lang !== state.lang) return false;
        if (state.group === 'my') {
          if (!(it.channelId && subscribed[it.channelId])) return false;
        } else if (state.group !== 'all' && it.topic !== state.group) return false;
        if (state.cat !== 'all' && it.cats.indexOf(state.cat) === -1) return false;
        if (state.sub !== 'all' && it.subs.indexOf(state.sub) === -1) return false;
        if (state.q && it._hay.indexOf(state.q) === -1) return false;
        return true;
      }

      function sortItems(list) {
        var arr = list.slice();
        if (state.sort === 'new') {
          arr.sort(function (a, b) {
            var ta = Date.parse(a.published) || 0, tb = Date.parse(b.published) || 0;
            return tb - ta || (b.score || 0) - (a.score || 0);
          });
        } else if (state.sort === 'top') {
          arr.sort(function (a, b) { return (b.views || 0) - (a.views || 0); });
        } else {
          arr.sort(function (a, b) { return (b.score || 0) - (a.score || 0); });
        }
        return arr;
      }

      function render() {
        var list = sortItems(items.filter(matches));
        // режим «скрывать кликнутые» — убираем их из выдачи совсем
        if (ACCOUNT && settings.clickedMode === 'hide') {
          list = list.filter(function (it) { return !clicked[it.id]; });
        }
        // кликнутые ранее — в конец очереди (порядок внутри групп сохраняется)
        if (list.length) {
          var fresh = [], seen = [];
          for (var li = 0; li < list.length; li++) (clicked[list[li].id] ? seen : fresh).push(list[li]);
          list = fresh.concat(seen);
        }
        resetBtn.hidden = !Object.keys(clicked).length;
        if (!list.length) {
          grid.innerHTML = '<div class="prf-videos__state" style="grid-column:1/-1">' + esc(T.empty) + '</div>';
          moreWrap.style.display = 'none';
          return;
        }
        grid.innerHTML = list.slice(0, state.limit).map(cardHtml).join('');
        Array.prototype.forEach.call(grid.querySelectorAll('.prf-videos__thumb img'), function (img) {
          img.addEventListener('error', function () {
            var box = img.parentNode;
            if (box) box.classList.add('is-missing');
          });
        });
        var rest = list.length - state.limit;
        moreWrap.style.display = rest > 0 ? '' : 'none';
        if (rest > 0) moreBtn.textContent = T.moreN(rest);
      }

      // ---------- клик по карточке: пометить кликнутым (в конец очереди) + аналитика ----------
      function onCardClick(ev) {
        var a = ev.target && ev.target.closest ? ev.target.closest('.prf-videos__card') : null;
        if (!a) return;
        var vid = a.getAttribute('data-id') || '';
        if (!vid) return;
        if (!clicked[vid]) {
          clicked[vid] = 1;
          persistClicked();
          if (ACCOUNT) {
            try {
              fetch(String(ACCOUNT.rest) + 'clicked', { method: 'POST', credentials: 'same-origin', keepalive: true,
                headers: { 'X-WP-Nonce': ACCOUNT.nonce, 'Content-Type': 'application/json' },
                body: JSON.stringify({ id: vid }) }).catch(function () {});
            } catch (e) { /* ignore */ }
          }
        }
        if (metrikaId) {
          try {
            if (typeof window.ym === 'function') {
              window.ym(Number(metrikaId), 'reachGoal', 'video_out', { video: vid });
            }
          } catch (e) { /* аналитика не должна ломать переход */ }
        }
        // после того как браузер откроет ссылку в новой вкладке — перестроить ленту
        setTimeout(render, 0);
      }
      grid.addEventListener('click', onCardClick);
      grid.addEventListener('auxclick', function (ev) { if (ev.button === 1) onCardClick(ev); });

      // ---------- панель личных настроек (только для залогиненных) ----------
      function togglePanel() {
        if (!panel || !gearBtn) return;
        if (panel.hidden) {
          buildPanel();
          panel.hidden = false;
          gearBtn.setAttribute('aria-expanded', 'true');
        } else {
          panel.hidden = true;
          gearBtn.setAttribute('aria-expanded', 'false');
        }
      }

      function buildPanel() {
        panel.innerHTML = '';
        var title = document.createElement('div');
        title.className = 'prf-videos__panel-title';
        title.textContent = T.settingsTitle;
        panel.appendChild(title);

        function addField(labelText, node) {
          var f = document.createElement('div');
          f.className = 'prf-videos__field';
          var t = document.createElement('div');
          t.className = 'prf-videos__field-title';
          t.textContent = labelText;
          f.appendChild(t);
          f.appendChild(node);
          panel.appendChild(f);
        }
        function makeSelect(opts, current) {
          var s = document.createElement('select');
          s.className = 'prf-videos__sort prf-videos__panel-select';
          opts.forEach(function (p) {
            var o = document.createElement('option');
            o.value = p[0];
            o.textContent = p[1];
            s.appendChild(o);
          });
          s.value = current;
          return s;
        }
        function makeChecks(ids, currentArr, labelFn) {
          var wrap = document.createElement('div');
          wrap.className = 'prf-videos__checks';
          var boxes = [];
          ids.forEach(function (id) {
            var lab = document.createElement('label');
            lab.className = 'prf-videos__check';
            var cb = document.createElement('input');
            cb.type = 'checkbox';
            cb.value = id;
            cb.checked = inList(currentArr, id);
            lab.appendChild(cb);
            lab.appendChild(document.createTextNode(' ' + (labelFn ? labelFn(id) : id)));
            wrap.appendChild(lab);
            boxes.push(cb);
          });
          return { wrap: wrap, boxes: boxes };
        }
        function ord(arr, order) {
          return arr.slice().sort(function (a, b) {
            var ia = order.indexOf(a), ib = order.indexOf(b);
            if (ia === -1) ia = 999; if (ib === -1) ib = 999;
            return ia - ib;
          });
        }
        function checkedVals(boxes) {
          return boxes.filter(function (b) { return b.checked; }).map(function (b) { return b.value; });
        }

        var selLang = makeSelect([['', T.optLangAuto], ['ru', 'Русский'], ['en', 'English']], settings.lang);
        var selSort = makeSelect([['new', T.sortNew], ['score', T.sortScore], ['top', T.sortTop]], settings.sort);
        var selClicked = makeSelect([['end', T.optClickedEnd], ['hide', T.optClickedHide]], settings.clickedMode);
        addField(T.optLang, selLang);
        addField(T.optSort, selSort);
        addField(T.optClicked, selClicked);

        var grpChecks = makeChecks(ord(allGroups, groupOrder), settings.hideGroups, groupLabel);
        addField(T.optHideGroups, grpChecks.wrap);
        var catChecks = makeChecks(ord(allCats, catOrder), settings.hideCats, catLabel);
        addField(T.optHideCats, catChecks.wrap);
        var subChecks = allSubs.length ? makeChecks(ord(allSubs, SUB_ORDER), settings.hideSubs, subLabel) : null;
        if (subChecks) addField(T.optHideSubs, subChecks.wrap);

        var actions = document.createElement('div');
        actions.className = 'prf-videos__actions';
        var saveBtn = document.createElement('button');
        saveBtn.type = 'button';
        saveBtn.className = 'prf-videos__btn';
        saveBtn.textContent = T.save;
        var resetBtn2 = document.createElement('button');
        resetBtn2.type = 'button';
        resetBtn2.className = 'prf-videos__btn prf-videos__btn--ghost';
        resetBtn2.textContent = T.resetSettings;
        var msg = document.createElement('span');
        msg.className = 'prf-videos__msg';
        actions.appendChild(saveBtn);
        actions.appendChild(resetBtn2);
        actions.appendChild(msg);
        panel.appendChild(actions);

        // ---- импорт подписок YouTube (Google Takeout → subscriptions.csv) ----
        var sf = document.createElement('div');
        sf.className = 'prf-videos__field';
        var st = document.createElement('div');
        st.className = 'prf-videos__field-title';
        st.textContent = T.importTitle;
        var sh = document.createElement('div');
        sh.className = 'prf-videos__hint';
        sh.textContent = T.importHint;
        var srow = document.createElement('div');
        srow.className = 'prf-videos__actions';
        var file = document.createElement('input');
        file.type = 'file';
        file.accept = '.csv,text/csv,.txt,.json';
        file.className = 'prf-videos__file';
        var upBtn = document.createElement('button');
        upBtn.type = 'button';
        upBtn.className = 'prf-videos__btn prf-videos__btn--ghost';
        upBtn.textContent = T.importBtn;
        var clrBtn = document.createElement('button');
        clrBtn.type = 'button';
        clrBtn.className = 'prf-videos__btn prf-videos__btn--ghost';
        clrBtn.textContent = T.importClear;
        clrBtn.hidden = !subsCount;
        var smsg = document.createElement('span');
        smsg.className = 'prf-videos__msg';
        var scount = document.createElement('div');
        scount.className = 'prf-videos__hint';
        scount.textContent = subsCount ? T.importCount(subsCount) : T.importNone;
        srow.appendChild(file);
        srow.appendChild(upBtn);
        srow.appendChild(clrBtn);
        srow.appendChild(smsg);
        sf.appendChild(st);
        sf.appendChild(sh);
        sf.appendChild(srow);
        sf.appendChild(scount);
        panel.appendChild(sf);

        upBtn.addEventListener('click', function () {
          if (!file.files || !file.files[0]) { smsg.textContent = T.importNoFile; return; }
          var reader = new FileReader();
          reader.onload = function () {
            smsg.textContent = T.importing;
            upBtn.disabled = true;
            fetch(String(ACCOUNT.rest) + 'subscriptions', {
              method: 'POST', credentials: 'same-origin',
              headers: { 'X-WP-Nonce': ACCOUNT.nonce, 'Content-Type': 'text/csv' },
              body: String(reader.result || '')
            }).then(function (r) {
              return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, j: j }; });
            }).then(function (res) {
              if (!res.ok) throw new Error((res.j && res.j.message) || 'HTTP error');
              subsCount = res.j.count || (res.j.subscriptions || []).length;
              scount.textContent = T.importCount(subsCount);
              clrBtn.hidden = !subsCount;
              smsg.textContent = T.imported(subsCount);
              upBtn.disabled = false;
            }).catch(function (e) {
              smsg.textContent = T.importError + (e && e.message ? e.message : '');
              upBtn.disabled = false;
            });
          };
          reader.onerror = function () { smsg.textContent = T.importError + 'read'; };
          reader.readAsText(file.files[0]);
        });

        clrBtn.addEventListener('click', function () {
          upBtn.disabled = true;
          clrBtn.disabled = true;
          smsg.textContent = T.importing;
          fetch(String(ACCOUNT.rest) + 'subscriptions', {
            method: 'POST', credentials: 'same-origin',
            headers: { 'X-WP-Nonce': ACCOUNT.nonce, 'Content-Type': 'application/json' },
            body: JSON.stringify({ clear: true })
          }).then(function (r) {
            if (!r.ok) throw new Error('HTTP ' + r.status);
            subsCount = 0;
            clrBtn.hidden = true;
            scount.textContent = T.importNone;
            smsg.textContent = T.importClearDone;
            setTimeout(function () { try { location.reload(); } catch (e) { /* ignore */ } }, 600);
          }).catch(function (e) {
            smsg.textContent = T.importError + (e && e.message ? e.message : '');
            upBtn.disabled = false;
            clrBtn.disabled = false;
          });
        });

        function send(payload) {
          msg.textContent = T.saving;
          saveBtn.disabled = true;
          resetBtn2.disabled = true;
          fetch(String(ACCOUNT.rest) + 'settings', {
            method: 'POST', credentials: 'same-origin',
            headers: { 'X-WP-Nonce': ACCOUNT.nonce, 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          }).then(function (r) {
            if (!r.ok) throw new Error('HTTP ' + r.status);
            return r.json();
          }).then(function () {
            msg.textContent = T.saved;
            setTimeout(function () { try { location.reload(); } catch (e) { /* ignore */ } }, 450);
          }).catch(function () {
            msg.textContent = T.saveError;
            saveBtn.disabled = false;
            resetBtn2.disabled = false;
          });
        }
        saveBtn.addEventListener('click', function () {
          send({
            lang: selLang.value,
            sort: selSort.value,
            clickedMode: selClicked.value,
            hideGroups: checkedVals(grpChecks.boxes),
            hideCats: checkedVals(catChecks.boxes),
            hideSubs: subChecks ? checkedVals(subChecks.boxes) : []
          });
        });
        resetBtn2.addEventListener('click', function () {
          send({ lang: '', sort: 'new', clickedMode: 'end', hideGroups: [], hideCats: [], hideSubs: [] });
        });
      }

      setLang(defaultLang);
    }).catch(fail);
  }

  function scan() {
    var nodes = document.querySelectorAll('.prf-videos[data-feed]');
    Array.prototype.forEach.call(nodes, init);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', scan);
  } else {
    scan();
  }

  window.PortfolioVideos = { init: init, rescan: scan };
})();
