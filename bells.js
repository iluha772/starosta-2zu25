(() => {
  const SCHEDULES = {
    mon: {
      label: 'ПН',
      title: 'Понедельник',
      items: [
        { num: '1 пара', sub: 'Классный час «Разговоры о важном»', start: '08:45', end: '09:30' },
        { num: '2 пара', start: '09:40', end: '10:50' },
        { num: '3 пара', start: '10:55', end: '12:05' },
        { num: '4 пара', start: '12:35', end: '13:45' },
        { num: '5 пара', start: '13:55', end: '15:05' }
      ]
    },
    mid: {
      label: 'ВТ–ЧТ',
      title: 'Вторник, среда, четверг',
      items: [
        { num: '1 пара', start: '08:45', end: '10:15' },
        { num: '2 пара', start: '10:25', end: '11:55' },
        { num: '3 пара', start: '12:25', end: '13:55' },
        { num: '4 пара', start: '14:05', end: '15:05' }
      ]
    },
    end: {
      label: 'ПТ, СБ',
      title: 'Пятница, суббота',
      items: [
        { num: '1 пара', start: '08:45', end: '09:45' },
        { num: '2 пара', start: '09:55', end: '10:55' },
        { num: '3 пара', start: '11:05', end: '12:05' },
        { num: '4 пара', start: '12:15', end: '13:15' }
      ]
    }
  };

  const FULL_DAYS = [
    { re: /понедельник/i, key: 'mon' },
    { re: /вторник/i, key: 'mid' },
    { re: /среда/i, key: 'mid' },
    { re: /четверг/i, key: 'mid' },
    { re: /пятница/i, key: 'end' },
    { re: /суббота/i, key: 'end' }
  ];

  const SHORT_DAYS = [
    { re: /^пн\.?$/i, key: 'mon' },
    { re: /^(вт|ср|чт)\.?$/i, key: 'mid' },
    { re: /^(пт|сб)\.?$/i, key: 'end' }
  ];

  const TIME_ONLY_RE = /^\d{1,2}[:.]\d{2}\s*[–—-]\s*\d{1,2}[:.]\d{2}$/;
  const TIME_RE = /\b\d{1,2}[:.]\d{2}\s*[–—-]\s*\d{1,2}[:.]\d{2}\b/;
  const SLOT_LABEL_RE = /^(?:[1-5]\s*пара|кл\.?\s*час)(?:\s*[•·|–—-]?\s*\d{1,2}[:.]\d{2}\s*[–—-]\s*\d{1,2}[:.]\d{2})?$/i;
  const NUM_BADGE_RE = /^[1-5]\.?$/;

  const toMin = (t) => {
    const [h, m] = t.split(':').map(Number);
    return h * 60 + m;
  };

  const fmtDiff = (mins) => {
    if (mins < 60) return `${mins} мин`;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m ? `${h} ч ${m} мин` : `${h} ч`;
  };

  const getTodayKey = () => {
    const d = new Date().getDay();
    if (d === 1) return 'mon';
    if (d >= 2 && d <= 4) return 'mid';
    if (d === 5 || d === 6) return 'end';
    return 'mon';
  };

  const getLiveStatus = () => {
    const now = new Date();
    if (now.getDay() === 0) {
      return { text: 'Выходной • впереди звонки на ПН', activeIdx: -1, key: 'mon' };
    }
    const key = getTodayKey();
    const items = SCHEDULES[key].items;
    const cur = now.getHours() * 60 + now.getMinutes();

    if (cur < toMin(items[0].start)) {
      return { text: `До 1 пары ${fmtDiff(toMin(items[0].start) - cur)} (в ${items[0].start})`, activeIdx: -1, key };
    }
    for (let i = 0; i < items.length; i++) {
      const s = toMin(items[i].start);
      const e = toMin(items[i].end);
      if (cur >= s && cur < e) {
        return { text: `Сейчас ${items[i].num} • до звонка ${fmtDiff(e - cur)}`, activeIdx: i, key };
      }
      if (i < items.length - 1) {
        const nextS = toMin(items[i + 1].start);
        if (cur >= e && cur < nextS) {
          return { text: `Перемена • до ${items[i + 1].num} ${fmtDiff(nextS - cur)}`, activeIdx: -1, key };
        }
      }
    }
    return { text: 'На сегодня пары закончились', activeIdx: -1, key };
  };

  const getColors = () => {
    const isDark = document.documentElement.classList.contains('dark');
    return {
      isDark,
      bg: isDark ? '#0f172a' : '#ffffff',
      card: isDark ? '#1e293b' : '#f8fafc',
      border: isDark ? '#334155' : '#e2e8f0',
      text: isDark ? '#f8fafc' : '#0f172a',
      muted: isDark ? '#94a3b8' : '#64748b',
      accent: isDark ? '#a5b4fc' : '#4338ca'
    };
  };

  const isVisible = (el) => {
    if (!el || !el.isConnected) return false;
    const st = window.getComputedStyle(el);
    return st.display !== 'none' && st.visibility !== 'hidden' && el.offsetParent !== null;
  };

  const isOtherTabVisible = () => {
    const nodes = document.querySelectorAll('input, button, h2, h3');
    for (const el of nodes) {
      if (!isVisible(el) || el.closest('nav, header, #starosta-bells-inline')) continue;
      const ph = (el.getAttribute('placeholder') || '').toLowerCase();
      const txt = (el.textContent || '').trim().toLowerCase();
      if (
        ph.includes('поиск по фамилии') ||
        txt.includes('сохранить день') ||
        txt.includes('сформировать отчёт') ||
        txt.includes('скачать csv') ||
        txt.includes('экспорт в excel')
      ) {
        return true;
      }
    }
    return false;
  };

  const findScheduleContainer = () => {
    if (isOtherTabVisible()) return null;

    const direct = document.querySelectorAll(
      '[id*="schedule" i], [id*="pair" i], [id*="lesson" i], [data-tab="schedule"], [data-tab="pairs"], [data-view="schedule"]'
    );
    for (const el of direct) {
      if (el.closest('nav, header, #starosta-bells-inline')) continue;
      if (el.tagName === 'BUTTON' || el.tagName === 'A') continue;
      if (isVisible(el)) return el;
    }

    const triggers = ['обновить с сайта', 'загрузить pdf', 'автообновление'];
    for (const el of document.querySelectorAll('button, a, div, span, h2, h3')) {
      if (el.closest('#starosta-bells-inline, nav, header')) continue;
      if (el.children.length > 3 || !isVisible(el)) continue;
      const txt = (el.textContent || '').trim().toLowerCase();
      if (!triggers.some((t) => txt.includes(t))) continue;

      let box = el.parentElement;
      while (box && box.parentElement && box.parentElement.tagName !== 'MAIN' && box.parentElement !== document.body) {
        box = box.parentElement;
      }
      if (box && isVisible(box)) return box;
    }
    return null;
  };

  const matchSingleFullDay = (text) => {
    let found = null;
    for (const d of FULL_DAYS) {
      if (d.re.test(text)) {
        if (found) return null;
        found = d.key;
      }
    }
    return found;
  };

  const detectActiveDayInContainer = (container) => {
    const btns = Array.from(container.querySelectorAll('button')).filter(
      (b) => !b.closest('#starosta-bells-inline') && isVisible(b)
    );
    for (const b of btns) {
      const txt = (b.textContent || '').trim();
      const shortMatch = SHORT_DAYS.find((d) => d.re.test(txt));
      const fullMatch = !shortMatch ? FULL_DAYS.find((d) => d.re.test(txt)) : null;
      const key = (shortMatch || fullMatch)?.key;
      if (!key) continue;

      const cls = b.className || '';
      const active =
        b.getAttribute('aria-pressed') === 'true' ||
        b.getAttribute('aria-selected') === 'true' ||
        /\b(bg-indigo|bg-blue|bg-violet|bg-primary|active)\b/i.test(cls);
      if (active) return key;
    }

    for (const h of container.querySelectorAll('h1, h2, h3, h4')) {
      if (h.closest('#starosta-bells-inline') || !isVisible(h)) continue;
      const k = matchSingleFullDay(h.textContent || '');
      if (k) return k;
    }
    return getTodayKey();
  };

  const getCleanText = (el) => {
    const clone = el.cloneNode(true);
    clone.querySelectorAll('[data-starosta-bell-line="1"]').forEach((n) => n.remove());
    return (clone.textContent || '').trim();
  };

  const parseSlotNumber = (text) => {
    const t = text.trim().toLowerCase();
    if (t.includes('кл') || t.includes('разговоры')) return 'class_hour';
    const m = t.match(/^([1-5])(?:\s*пара|\.?)/);
    return m ? parseInt(m[1], 10) : null;
  };

  const getBellItem = (dayKey, slotNum, shiftMonday) => {
    const items = SCHEDULES[dayKey].items;
    if (slotNum === 'class_hour') return items[0];
    const idx = dayKey === 'mon' && shiftMonday ? slotNum : slotNum - 1;
    return idx >= 0 && idx < items.length ? items[idx] : null;
  };

  const findSlotBadges = (scope) => {
    const candidates = Array.from(scope.querySelectorAll('span, div, b, strong, p')).filter((el) => {
      if (el.closest('#starosta-bells-inline, button, a, nav, header')) return false;
      if (el.dataset.starostaBellLine === '1' || el.children.length > 0 || !isVisible(el)) return false;
      const txt = (el.textContent || '').trim();
      return SLOT_LABEL_RE.test(txt) || NUM_BADGE_RE.test(txt);
    });

    const explicit = candidates.filter((el) => SLOT_LABEL_RE.test((el.textContent || '').trim()));
    return explicit.length > 0 ? explicit : candidates;
  };

  const findLessonRow = (badge, scope, allBadges) => {
    let cur = badge.parentElement;
    let best = null;
    while (cur && cur !== scope) {
      const count = allBadges.filter((b) => cur.contains(b)).length;
      if (count > 1) break;
      const txt = getCleanText(cur);
      if (txt.length > (badge.textContent || '').trim().length + 3) {
        best = cur;
      }
      cur = cur.parentElement;
    }
    return best || badge.parentElement;
  };

  const findSubjectElement = (row, badge) => {
    const els = Array.from(row.querySelectorAll('h3, h4, h5, p, div, span, strong, b')).filter((el) => {
      if (el === badge || el.contains(badge) || badge.contains(el)) return false;
      if (el.closest('button, a, [data-starosta-bell-line="1"]')) return false;
      if (!isVisible(el)) return false;

      const hasBlockChild = Array.from(el.children).some(
        (ch) => ch.dataset.starostaBellLine !== '1' && !['BR', 'SVG'].includes(ch.tagName)
      );
      if (hasBlockChild) return false;

      const txt = getCleanText(el);
      if (txt.length < 3) return false;
      if (TIME_ONLY_RE.test(txt) || SLOT_LABEL_RE.test(txt) || NUM_BADGE_RE.test(txt)) return false;
      if (/^(каб\.?|ауд\.?|корп\.?|преп\.?|нет пар|окно|замена)/i.test(txt)) return false;
      return true;
    });

    if (els.length === 0) return null;

    els.sort((a, b) => {
      const score = (el) => {
        let s = 0;
        const st = window.getComputedStyle(el);
        const weight = parseInt(st.fontWeight, 10) || 400;
        const size = parseFloat(st.fontSize) || 14;
        if (weight >= 600) s += 4;
        if (size >= 14) s += 2;
        if (['H3', 'H4', 'H5', 'STRONG', 'B'].includes(el.tagName)) s += 3;
        return s;
      };
      return score(b) - score(a);
    });

    return els[0];
  };

  const injectTimeUnderSubject = (row, badge, timeText, colors) => {
    // Скрываем старое отдельное время, если оно было зашито в карточку
    Array.from(row.querySelectorAll('span, div, p')).forEach((el) => {
      if (el === badge || el.dataset.starostaBellLine === '1' || el.children.length > 0) return;
      const t = (el.textContent || '').trim();
      if (TIME_ONLY_RE.test(t) && t !== timeText) {
        el.style.display = 'none';
      }
    });

    const existing = row.querySelector('[data-starosta-bell-line="1"]');
    const label = `🔔 ${timeText}`;
    if (existing) {
      if (existing.textContent !== label) existing.textContent = label;
      existing.style.color = colors.accent;
      return;
    }

    const subjectEl = findSubjectElement(row, badge);
    if (!subjectEl) return;

    const bellLine = document.createElement('div');
    bellLine.dataset.starostaBellLine = '1';
    bellLine.textContent = label;
    Object.assign(bellLine.style, {
      display: 'block',
      marginTop: '3px',
      fontSize: '12px',
      fontWeight: '600',
      lineHeight: '1.3',
      color: colors.accent
    });

    const parent = subjectEl.parentElement;
    const pStyle = parent ? window.getComputedStyle(parent) : null;
    const isParentHorizontalFlex =
      pStyle && pStyle.display.includes('flex') && !pStyle.flexDirection.startsWith('column');

    if (isParentHorizontalFlex && parent !== row) {
      parent.insertAdjacentElement('afterend', bellLine);
    } else if (isParentHorizontalFlex) {
      subjectEl.appendChild(bellLine);
    } else {
      subjectEl.insertAdjacentElement('afterend', bellLine);
    }
  };

  const patchScope = (scope, dayKey, colors) => {
    const badges = findSlotBadges(scope);
    if (badges.length === 0) return;

    const rows = [];
    const seen = new Set();
    for (const badge of badges) {
      const row = findLessonRow(badge, scope, badges);
      if (!row || seen.has(row)) continue;
      seen.add(row);
      const slotNum = parseSlotNumber(badge.textContent || '');
      if (slotNum !== null) rows.push({ row, badge, slotNum });
    }

    const hasSeparateClassHour =
      dayKey === 'mon' &&
      rows.some((r) => r.slotNum === 'class_hour') &&
      rows.some((r) => r.slotNum === 1 && !/кл\.?\s*час|разговоры/i.test(getCleanText(r.row)));

    for (const { row, badge, slotNum } of rows) {
      const item = getBellItem(dayKey, slotNum, hasSeparateClassHour);
      if (!item) continue;
      injectTimeUnderSubject(row, badge, `${item.start} – ${item.end}`, colors);
    }
  };

  const patchAllLessons = (container) => {
    const colors = getColors();
    const blocks = Array.from(container.querySelectorAll('div, section, article')).filter(
      (el) => !el.closest('#starosta-bells-inline') && isVisible(el)
    );

    const dayCards = [];
    for (const el of blocks) {
      const txt = getCleanText(el);
      const dayKey = matchSingleFullDay(txt);
      if (!dayKey) continue;
      if (findSlotBadges(el).length === 0) continue;

      const hasTighterChild = Array.from(el.querySelectorAll('div, section, article')).some((ch) => {
        if (ch.closest('#starosta-bells-inline') || !isVisible(ch)) return false;
        return matchSingleFullDay(getCleanText(ch)) === dayKey && findSlotBadges(ch).length > 0;
      });
      if (!hasTighterChild) dayCards.push({ el, dayKey });
    }

    if (dayCards.length > 0) {
      for (const { el, dayKey } of dayCards) {
        patchScope(el, dayKey, colors);
      }
    } else {
      const activeDay = detectActiveDayInContainer(container);
      patchScope(container, activeDay, colors);
    }
  };

  let inlineTab = getTodayKey();
  let inlineOpen = false;
  let isSyncing = false;

  const renderInlineBar = (box) => {
    const c = getColors();
    const live = getLiveStatus();
    const sched = SCHEDULES[inlineTab];

    Object.assign(box.style, {
      background: c.bg,
      color: c.text,
      border: `1px solid ${c.border}`,
      borderRadius: '14px',
      padding: '10px 12px',
      marginBottom: '12px',
      fontFamily: 'inherit'
    });

    box.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
        <div style="min-width:0;">
          <div style="font-size:13.5px;font-weight:700;">🔔 Звонки</div>
          <div style="font-size:11.5px;color:${c.muted};margin-top:1px;">${live.text}</div>
        </div>
        <button id="bells-inline-toggle" type="button" style="flex-shrink:0;padding:5px 10px;border-radius:8px;border:1px solid ${c.border};background:${c.card};color:${c.text};font-size:12px;font-weight:600;cursor:pointer;">
          ${inlineOpen ? 'Скрыть' : 'Таблица'}
        </button>
      </div>
      ${inlineOpen ? `
        <div style="margin-top:10px;padding-top:10px;border-top:1px solid ${c.border};">
          <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:8px;">
            ${Object.entries(SCHEDULES).map(([k, v]) => `
              <button data-tab="${k}" type="button" style="padding:6px;border-radius:9px;border:1px solid ${inlineTab === k ? '#4f46e5' : c.border};background:${inlineTab === k ? '#4f46e5' : c.card};color:${inlineTab === k ? '#ffffff' : c.text};font-size:12px;font-weight:600;cursor:pointer;">
                ${v.label}${live.key === k ? ' •' : ''}
              </button>
            `).join('')}
          </div>
          <div style="display:flex;flex-direction:column;gap:6px;">
            ${sched.items.map((item, idx) => {
              const isNow = inlineTab === live.key && idx === live.activeIdx;
              return `
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;border-radius:10px;background:${isNow ? 'rgba(79,70,229,0.16)' : c.card};border:1px solid ${isNow ? '#6366f1' : c.border};">
                  <div>
                    <div style="font-size:13px;font-weight:700;">${item.num}</div>
                    ${item.sub ? `<div style="font-size:11px;color:${c.muted};">${item.sub}</div>` : ''}
                  </div>
                  <div style="font-size:13.5px;font-weight:700;white-space:nowrap;color:${isNow ? c.accent : c.text};">
                    ${item.start} – ${item.end}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      ` : ''}
    `;

    box.querySelector('#bells-inline-toggle').onclick = () => {
      inlineOpen = !inlineOpen;
      renderInlineBar(box);
    };
    box.querySelectorAll('[data-tab]').forEach((tabBtn) => {
      tabBtn.onclick = () => {
        inlineTab = tabBtn.getAttribute('data-tab');
        renderInlineBar(box);
      };
    });
  };

  const sync = () => {
    if (isSyncing) return;
    isSyncing = true;
    try {
      document.getElementById('starosta-bells-btn')?.remove();
      document.getElementById('starosta-bells-modal')?.remove();

      const container = findScheduleContainer();
      const existingBar = document.getElementById('starosta-bells-inline');

      if (!container) {
        if (existingBar) existingBar.remove();
        return;
      }

      let bar = existingBar;
      if (!bar || bar.parentElement !== container) {
        if (bar) bar.remove();
        bar = document.createElement('div');
        bar.id = 'starosta-bells-inline';
        container.prepend(bar);
      }

      renderInlineBar(bar);
      patchAllLessons(container);
    } finally {
      isSyncing = false;
    }
  };

  const start = () => {
    let timer = null;
    const scheduleSync = () => {
      clearTimeout(timer);
      timer = setTimeout(sync, 80);
    };

    const observer = new MutationObserver((mutations) => {
      if (isSyncing) return;
      const relevant = mutations.some((m) => {
        const t = m.target;
        return !(t && t.closest && t.closest('#starosta-bells-inline'));
      });
      if (relevant) scheduleSync();
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'style']
    });
    document.addEventListener('click', scheduleSync, true);
    setInterval(sync, 60000);
    sync();
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
