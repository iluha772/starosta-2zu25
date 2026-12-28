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

  const DAY_MAP = [
    { re: /понедельник/i, key: 'mon' },
    { re: /вторник/i, key: 'mid' },
    { re: /среда/i, key: 'mid' },
    { re: /четверг/i, key: 'mid' },
    { re: /пятница/i, key: 'end' },
    { re: /суббота/i, key: 'end' }
  ];

  const TIME_RE = /\b\d{1,2}[:.]\d{2}\s*[–—-]\s*\d{1,2}[:.]\d{2}\b/;
  const SLOT_RE = /^(кл\.?\s*час|[1-5]\s*пара)(?:\s*[•·|–—-]?\s*\d{1,2}[:.]\d{2}\s*[–—-]\s*\d{1,2}[:.]\d{2})?$/i;
  const ANY_SLOT_RE = /\b([1-5]\s*пара|кл\.?\s*час)\b/i;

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
    const d = now.getDay();
    if (d === 0) return { text: 'Сегодня выходной • впереди звонки на ПН', activeIdx: -1, key: 'mon' };

    const key = getTodayKey();
    const items = SCHEDULES[key].items;
    const cur = now.getHours() * 60 + now.getMinutes();

    if (cur < toMin(items[0].start)) {
      return { text: `До 1 пары ${fmtDiff(toMin(items[0].start) - cur)} (начало в ${items[0].start})`, activeIdx: -1, key };
    }

    for (let i = 0; i < items.length; i++) {
      const s = toMin(items[i].start);
      const e = toMin(items[i].end);
      if (cur >= s && cur < e) {
        return { text: `Сейчас: ${items[i].num} • до звонка ${fmtDiff(e - cur)}`, activeIdx: i, key };
      }
      if (i < items.length - 1) {
        const nextS = toMin(items[i + 1].start);
        if (cur >= e && cur < nextS) {
          return { text: `Перемена • до ${items[i + 1].num} осталось ${fmtDiff(nextS - cur)}`, activeIdx: -1, key };
        }
      }
    }

    return { text: 'На сегодня занятия закончились', activeIdx: -1, key };
  };

  const getColors = () => {
    const isDark = document.documentElement.classList.contains('dark');
    return {
      isDark,
      bg: isDark ? '#0f172a' : '#ffffff',
      card: isDark ? '#1e293b' : '#f8fafc',
      border: isDark ? '#334155' : '#e2e8f0',
      text: isDark ? '#f8fafc' : '#0f172a',
      muted: isDark ? '#94a3b8' : '#64748b'
    };
  };

  const buildBodyHtml = (activeTab, live, c, compact) => {
    const sched = SCHEDULES[activeTab];
    return `
      <div style="background:rgba(79,70,229,0.14);border:1px solid rgba(99,102,241,0.35);color:${c.isDark ? '#c7d2fe' : '#3730a3'};border-radius:10px;padding:8px 11px;font-size:12.5px;font-weight:600;margin-bottom:10px;">
        ${live.text}
      </div>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:10px;">
        ${Object.entries(SCHEDULES).map(([k, v]) => `
          <button data-tab="${k}" type="button" style="padding:7px 6px;border-radius:10px;border:1px solid ${activeTab === k ? '#4f46e5' : c.border};background:${activeTab === k ? '#4f46e5' : c.card};color:${activeTab === k ? '#ffffff' : c.text};font-size:12.5px;font-weight:600;cursor:pointer;">
            ${v.label}${live.key === k ? ' •' : ''}
          </button>
        `).join('')}
      </div>
      <div style="font-size:11.5px;color:${c.muted};margin-bottom:7px;">${sched.title}</div>
      <div style="display:flex;flex-direction:column;gap:${compact ? '6px' : '8px'};">
        ${sched.items.map((item, idx) => {
          const isNow = activeTab === live.key && idx === live.activeIdx;
          const nextBreak = idx < sched.items.length - 1
            ? toMin(sched.items[idx + 1].start) - toMin(item.end)
            : null;
          return `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:${compact ? '8px 10px' : '10px 12px'};border-radius:11px;background:${isNow ? 'rgba(79,70,229,0.18)' : c.card};border:1px solid ${isNow ? '#6366f1' : c.border};">
              <div>
                <div style="font-size:13.5px;font-weight:700;">${item.num}</div>
                ${item.sub ? `<div style="font-size:11px;color:${c.muted};margin-top:2px;">${item.sub}</div>` : ''}
                ${nextBreak ? `<div style="font-size:11px;color:${c.muted};margin-top:2px;">Перемена после: ${nextBreak} мин</div>` : ''}
              </div>
              <div style="font-size:14px;font-weight:700;white-space:nowrap;color:${isNow ? '#818cf8' : c.text};">
                ${item.start} – ${item.end}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  };

  const isVisible = (el) => {
    if (!el || !el.isConnected) return false;
    const style = window.getComputedStyle(el);
    return style.display !== 'none' && style.visibility !== 'hidden' && el.offsetParent !== null;
  };

  const findScheduleContainer = () => {
    const direct = document.querySelectorAll('[id*="schedule" i], [data-tab="schedule"], [data-view="schedule"]');
    for (const el of direct) {
      if (el.closest('nav, header, #starosta-bells-inline, #starosta-bells-modal')) continue;
      if (el.tagName === 'BUTTON' || el.tagName === 'A') continue;
      if (isVisible(el)) return el;
    }

    const triggers = ['обновить с сайта', 'загрузить pdf', 'автообновление'];
    const nodes = document.querySelectorAll('button, a, div, span, h2, h3');
    for (const el of nodes) {
      if (el.closest('#starosta-bells-inline, #starosta-bells-modal, nav, header')) continue;
      if (el.children.length > 3) continue;
      const txt = (el.textContent || '').trim().toLowerCase();
      if (!triggers.some((t) => txt.includes(t))) continue;
      if (!isVisible(el)) continue;

      let container = el.parentElement;
      while (container && container.parentElement && container.parentElement.tagName !== 'MAIN' && container.parentElement !== document.body) {
        container = container.parentElement;
      }
      if (container && isVisible(container)) return container;
    }
    return null;
  };

  const getTimeForSlot = (dayKey, slotLabel, hasClassHour) => {
    const items = SCHEDULES[dayKey].items;
    const low = slotLabel.toLowerCase();
    if (low.includes('кл') || low.includes('разговоры')) {
      return `${items[0].start}–${items[0].end}`;
    }
    const m = low.match(/(\d)\s*пар/);
    if (!m) return null;
    const n = parseInt(m[1], 10);
    const idx = dayKey === 'mon' && hasClassHour ? n : n - 1;
    if (idx >= 0 && idx < items.length) {
      return `${items[idx].start}–${items[idx].end}`;
    }
    return null;
  };

  const matchSingleDay = (text) => {
    let found = null;
    for (const d of DAY_MAP) {
      if (d.re.test(text)) {
        if (found) return null;
        found = d.key;
      }
    }
    return found;
  };

  const patchLessonTimes = (container) => {
    const allBlocks = Array.from(container.querySelectorAll('div, section, article'));
    const dayCards = [];

    for (const el of allBlocks) {
      if (el.closest('#starosta-bells-inline, #starosta-bells-modal')) continue;
      const txt = el.textContent || '';
      if (!ANY_SLOT_RE.test(txt)) continue;
      const dayKey = matchSingleDay(txt);
      if (!dayKey) continue;

      const hasTighterChild = Array.from(el.querySelectorAll('div, section, article')).some((child) => {
        if (child.closest('#starosta-bells-inline')) return false;
        const cTxt = child.textContent || '';
        return ANY_SLOT_RE.test(cTxt) && matchSingleDay(cTxt) === dayKey;
      });
      if (!hasTighterChild) dayCards.push({ el, dayKey });
    }

    const c = getColors();

    for (const { el: card, dayKey } of dayCards) {
      const hasClassHour = /кл\.?\s*час|разговоры о важном/i.test(card.textContent || '');
      const slotEls = Array.from(card.querySelectorAll('span, div, b, strong, p')).filter((el) => {
        if (el.dataset.starostaBells === '1') return false;
        if (el.children.length > 0) return false;
        return SLOT_RE.test((el.textContent || '').trim());
      });

      for (const lbl of slotEls) {
        const raw = (lbl.textContent || '').trim();
        const exactTime = getTimeForSlot(dayKey, raw, hasClassHour);
        if (!exactTime) continue;

        if (TIME_RE.test(raw)) {
          const updated = raw.replace(TIME_RE, exactTime);
          if (lbl.textContent !== updated) lbl.textContent = updated;
          continue;
        }

        let row = lbl.parentElement;
        while (row && row !== card) {
          const slotsInRow = Array.from(row.querySelectorAll('span, div, b, strong, p')).filter(
            (x) => x.children.length === 0 && SLOT_RE.test((x.textContent || '').trim())
          ).length;
          if (slotsInRow > 1) {
            row = lbl.parentElement;
            break;
          }
          if (TIME_RE.test(row.textContent || '')) break;
          if (row.parentElement === card) break;
          row = row.parentElement;
        }

        let replacedExisting = false;
        if (row && row !== card) {
          const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
          let node;
          while ((node = walker.nextNode())) {
            if (node.parentElement && node.parentElement.dataset.starostaBells === '1') {
              if (node.nodeValue !== exactTime) node.nodeValue = exactTime;
              replacedExisting = true;
              break;
            }
            if (TIME_RE.test(node.nodeValue || '')) {
              const nextVal = node.nodeValue.replace(TIME_RE, exactTime);
              if (node.nodeValue !== nextVal) node.nodeValue = nextVal;
              replacedExisting = true;
              break;
            }
          }
        }

        if (!replacedExisting) {
          const nextEl = lbl.nextElementSibling;
          if (nextEl && nextEl.dataset.starostaBells === '1') {
            if (nextEl.textContent !== exactTime) nextEl.textContent = exactTime;
          } else {
            const badge = document.createElement('span');
            badge.dataset.starostaBells = '1';
            badge.textContent = exactTime;
            Object.assign(badge.style, {
              display: 'inline-block',
              marginLeft: '6px',
              padding: '1px 6px',
              borderRadius: '6px',
              fontSize: '11px',
              fontWeight: '600',
              background: 'rgba(79,70,229,0.14)',
              color: c.isDark ? '#c7d2fe' : '#3730a3',
              whiteSpace: 'nowrap'
            });
            lbl.insertAdjacentElement('afterend', badge);
          }
        }
      }
    }
  };

  let modalTab = getTodayKey();
  let inlineTab = getTodayKey();
  let inlineOpen = true;
  let isSyncing = false;

  const renderInlineBlock = (box) => {
    const c = getColors();
    const live = getLiveStatus();
    Object.assign(box.style, {
      background: c.bg,
      color: c.text,
      border: `1px solid ${c.border}`,
      borderRadius: '16px',
      padding: '14px',
      marginBottom: '14px',
      fontFamily: 'inherit'
    });

    box.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;${inlineOpen ? 'margin-bottom:10px;' : ''}">
        <div style="font-size:15px;font-weight:700;">🔔 Расписание звонков</div>
        <button id="bells-inline-toggle" type="button" style="padding:4px 10px;border-radius:8px;border:1px solid ${c.border};background:${c.card};color:${c.muted};font-size:12px;font-weight:600;cursor:pointer;">
          ${inlineOpen ? 'Свернуть' : 'Показать'}
        </button>
      </div>
      ${inlineOpen ? buildBodyHtml(inlineTab, live, c, true) : `<div style="font-size:12px;color:${c.muted};margin-top:6px;">${live.text}</div>`}
    `;

    box.querySelector('#bells-inline-toggle').onclick = () => {
      inlineOpen = !inlineOpen;
      renderInlineBlock(box);
    };
    box.querySelectorAll('[data-tab]').forEach((tabBtn) => {
      tabBtn.onclick = () => {
        inlineTab = tabBtn.getAttribute('data-tab');
        renderInlineBlock(box);
      };
    });
  };

  const syncScheduleTab = () => {
    if (isSyncing) return;
    isSyncing = true;
    try {
      const container = findScheduleContainer();
      const existing = document.getElementById('starosta-bells-inline');

      if (!container) {
        if (existing) existing.remove();
        return;
      }

      let box = existing;
      if (!box || box.parentElement !== container) {
        if (box) box.remove();
        box = document.createElement('div');
        box.id = 'starosta-bells-inline';
        box.dataset.starostaBells = '1';
        container.prepend(box);
      }

      renderInlineBlock(box);
      patchLessonTimes(container);
    } finally {
      isSyncing = false;
    }
  };

  const init = () => {
    if (document.getElementById('starosta-bells-btn')) return;

    const btn = document.createElement('button');
    btn.id = 'starosta-bells-btn';
    btn.type = 'button';
    btn.textContent = '🔔 Звонки';
    Object.assign(btn.style, {
      position: 'fixed',
      right: '14px',
      bottom: '84px',
      zIndex: '9990',
      padding: '10px 14px',
      borderRadius: '9999px',
      border: '1px solid rgba(99,102,241,0.45)',
      background: '#4f46e5',
      color: '#ffffff',
      fontSize: '13px',
      fontWeight: '600',
      fontFamily: 'inherit',
      boxShadow: '0 8px 20px rgba(79,70,229,0.35)',
      cursor: 'pointer'
    });

    const overlay = document.createElement('div');
    overlay.id = 'starosta-bells-modal';
    Object.assign(overlay.style, {
      position: 'fixed',
      inset: '0',
      zIndex: '9999',
      display: 'none',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '16px',
      background: 'rgba(15, 23, 42, 0.65)',
      backdropFilter: 'blur(4px)'
    });

    const renderModal = () => {
      const c = getColors();
      const live = getLiveStatus();
      overlay.innerHTML = `
        <div style="width:100%;max-width:400px;background:${c.bg};color:${c.text};border:1px solid ${c.border};border-radius:18px;padding:16px;box-shadow:0 20px 40px rgba(0,0,0,0.35);font-family:inherit;">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
            <div style="font-size:17px;font-weight:700;">🔔 Расписание звонков</div>
            <button id="bells-close" type="button" style="background:transparent;border:none;color:${c.muted};font-size:22px;line-height:1;cursor:pointer;padding:4px 8px;">✕</button>
          </div>
          ${buildBodyHtml(modalTab, live, c, false)}
        </div>
      `;

      overlay.querySelector('#bells-close').onclick = () => { overlay.style.display = 'none'; };
      overlay.querySelectorAll('[data-tab]').forEach((tabBtn) => {
        tabBtn.onclick = () => {
          modalTab = tabBtn.getAttribute('data-tab');
          renderModal();
        };
      });
    };

    btn.onclick = () => {
      modalTab = getTodayKey();
      renderModal();
      overlay.style.display = 'flex';
    };

    overlay.onclick = (e) => {
      if (e.target === overlay) overlay.style.display = 'none';
    };

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') overlay.style.display = 'none';
    });

    document.body.appendChild(btn);
    document.body.appendChild(overlay);

    let timer = null;
    const scheduleSync = () => {
      clearTimeout(timer);
      timer = setTimeout(syncScheduleTab, 80);
    };

    const observer = new MutationObserver((mutations) => {
      if (isSyncing) return;
      const relevant = mutations.some((m) => {
        const t = m.target;
        return !(t && t.closest && (t.closest('#starosta-bells-inline') || t.closest('#starosta-bells-modal')));
      });
      if (relevant) scheduleSync();
    });

    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style'] });
    document.addEventListener('click', scheduleSync, true);
    setInterval(syncScheduleTab, 60000);
    syncScheduleTab();
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
