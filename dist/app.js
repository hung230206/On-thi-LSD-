(() => {
  'use strict';
  const bank = window.QUESTION_BANK;
  const params = new URLSearchParams(window.location.search);
  const sharedTopic = params.has('share') ? bank.topics.find(t => t.id === params.get('share')) : null;
  if (params.has('share') && !sharedTopic) {
    document.querySelector('#app').innerHTML = '<p class="empty">Không tìm thấy chủ đề.</p>';
    return;
  }
  const topics = sharedTopic ? [sharedTopic] : bank.topics;
  const questions = sharedTopic ? bank.questions.filter(q => q.topic === sharedTopic.id) : bank.questions;
  const activeIds = new Set(questions.map(q => q.id));
  const questionAliases = Object.fromEntries(Object.entries(bank.questionAliases || {}).filter(([, id]) => activeIds.has(id)));
  const retiredQuestions = (bank.retiredQuestions || []).filter(q => activeIds.has(questionAliases[q.id] || q.id));
  const congresses = !sharedTopic || sharedTopic.id === 'dai-hoi' ? bank.congresses : [];
  const summaries = Object.fromEntries(Object.entries(window.STUDY_SUMMARIES).map(([tab, items]) => [tab,
    sharedTopic ? items.filter(item => item.topic === sharedTopic.id) : items
  ]));
  const storageKey = key => sharedTopic ? `${key}:share:${sharedTopic.id}` : key;
  // Retired versions are only used to resume old sessions with their original
  // option order. Every new practice/exam draws from the active bank.
  const byId = new Map([...questions, ...retiredQuestions].map(q => [q.id, q]));
  const activeById = new Map(questions.map(q => [q.id, q]));
  const canonicalId = id => questionAliases[id] || id;
  const app = document.querySelector('#app');
  const header = document.querySelector('#header-actions');
  const dialog = document.querySelector('#confirm-dialog');
  const STORAGE = storageKey('lsd-study-v1');
  const EXAM_STORAGE = storageKey('lsd-exam-v1');
  const EXAM_SIZE = 50;
  const EXAM_MS = 50 * 60 * 1000;
  const learning = window.LearningStore.create({ getItem: key => { try { return localStorage.getItem(storageKey(key)); } catch { return null; } }, setItem: (key, value) => localStorage.setItem(storageKey(key), value) }, questions, () => Date.now(), { aliases: questionAliases, retiredQuestions });
  const reviewNames = { 'wrong-starred': 'Câu sai và có sao', wrong: 'Câu sai', frequent: 'Sai nhiều lần', flagged: 'Đã đánh dấu sao' };
  const icons = {
    topics: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    mix: '<path d="M4 6h3c5 0 5 12 10 12h3M4 18h3c2.4 0 3.5-2.6 4.5-5M14 8c1-1.3 1.8-2 3-2h3"/><path d="m17 3 3 3-3 3m0 6 3 3-3 3"/>',
    exam: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 3h6v4H9zm0 9h6m-6 4h4"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    home: '<path d="m3 10 9-7 9 7v10H3V10Z"/><path d="M9 20v-7h6v7"/>',
    flag: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z"/>',
    chevron: '<path d="m6 9 6 6 6-6"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    cross: '<path d="m6 6 12 12M18 6 6 18"/>',
    book: '<path d="M12 6c-3-2-6-2-9-1v14c3-1 6-1 9 1m0-14c3-2 6-2 9-1v14c-3-1-6-1-9 1V6Z"/>'
  };
  const svg = name => `<svg viewBox="0 0 24 24" aria-hidden="true">${icons[name] || icons.book}</svg>`;
  const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const topicName = id => topics.find(t => t.id === id)?.name || '';
  let state = read();
  let screen = 'home';
  let reviewFilter = 'all';
  let reviewMode = 'wrong';
  let summaryTab = Object.keys(summaries).find(tab => summaries[tab].length) || 'stages';
  const summaryDetailsOpen = new Set(Object.entries(summaries).flatMap(([tab, items]) => items.map(item => `${tab}:${item.id}`)));
  let navOpen = window.matchMedia('(min-width: 951px)').matches;
  try { const pref = JSON.parse(localStorage.getItem(storageKey('lsd-ui-v1'))); if (typeof pref?.navOpen === 'boolean') navOpen = pref.navOpen; } catch {}
  let tickHandle;
  function read(key = STORAGE) {
    try {
      const saved = JSON.parse(localStorage.getItem(key));
      if (!saved || !Array.isArray(saved.ids) || !saved.ids.length || saved.ids.some(id => !byId.has(id))) return null;
      if (!['exam', 'practice'].includes(saved.mode) || !['active', 'finished'].includes(saved.status)) return null;
      if (sharedTopic && saved.mode !== 'practice') return null;
      if (!saved.answers || typeof saved.answers !== 'object' || !saved.revealed || !saved.grades || !Array.isArray(saved.flags)) return null;
      saved.index = Math.max(0, Math.min(saved.ids.length - 1, Number(saved.index) || 0));
      saved.ratings ||= {};
      saved.legacyCardGrades ||= {};
      for (const id of saved.ids) {
        if (byId.get(id).convertedFrom === 'card' && Object.hasOwn(saved.grades, id)) {
          saved.legacyCardGrades[id] = saved.grades[id]; delete saved.grades[id];
        }
      }
      if (saved.mode === 'exam' && (!Number.isFinite(saved.deadline) || saved.ids.length !== EXAM_SIZE || new Set(saved.ids).size !== EXAM_SIZE)) return null;
      if (saved.mode === 'practice' && new Set(saved.ids.map(canonicalId)).size !== saved.ids.length) {
        learning.importSession(saved);
        const currentId = saved.ids[saved.index];
        const representatives = new Map();
        for (const id of saved.ids) {
          const key = canonicalId(id), prior = representatives.get(key);
          if (!prior || id === currentId || (prior !== currentId && !Object.hasOwn(saved.answers, prior) && Object.hasOwn(saved.answers, id))) representatives.set(key, id);
        }
        saved.ids = [...representatives.values()];
        saved.index = saved.ids.indexOf(representatives.get(canonicalId(currentId)));
        for (const field of ['answers', 'grades', 'ratings', 'revealed', 'legacyCardGrades'])
          saved[field] = Object.fromEntries(Object.entries(saved[field]).filter(([id]) => saved.ids.includes(id)));
        saved.flags = saved.ids.filter(id => learning.get(id).flagged);
        try { localStorage.setItem(key, JSON.stringify(saved)); } catch {}
      }
      return saved;
    } catch { return null; }
  }
  function save() { try { if (state) { localStorage.setItem(STORAGE, JSON.stringify(state)); if (state.mode === 'exam') localStorage.setItem(EXAM_STORAGE, JSON.stringify(state)); } } catch {} }
  function shuffled(pool) {
    const a = [...pool];
    for (let i = a.length - 1; i > 0; i--) {
      const bytes = new Uint32Array(1);
      crypto.getRandomValues(bytes);
      const j = Math.floor((bytes[0] / 4294967296) * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  function startPractice(topic = null, congress = null, selection = null, label = null, index = 0) {
    const pool = selection
      ? [...new Map(selection.map(q => { const id = canonicalId(q.id); return [id, activeById.get(id)]; })).values()].filter(Boolean)
      : questions.filter(q => (!topic || q.topic === topic) && (!congress || q.congresses.includes(congress)));
    if (!pool.length) return;
    let ordered = selection ? pool : shuffled(pool);
    if (!selection) {
      const due = new Set(learning.pool('due').map(q => q.id));
      ordered = [...ordered.filter(q => due.has(q.id)), ...ordered.filter(q => !due.has(q.id))];
    }
    state = { id: crypto.randomUUID(), mode: 'practice', topic, congress, label, ids: ordered.map(q => q.id), index, answers: {}, grades: {}, ratings: {}, revealed: {}, flags: pool.filter(q => learning.get(q.id).flagged).map(q => q.id), status: 'active', startedAt: Date.now() };
    learning.importSession(state);
    save(); screen = 'session'; render(); window.scrollTo(0, 0);
  }
  function startExam() {
    if (sharedTopic) return;
    const pool = questions.filter(q => q.kind === 'choice');
    if (pool.length < EXAM_SIZE) return;
    const now = Date.now();
    state = { id: crypto.randomUUID(), mode: 'exam', topic: sharedTopic?.id || null, ids: shuffled(pool).slice(0, EXAM_SIZE).map(q => q.id), index: 0, answers: {}, grades: {}, ratings: {}, revealed: {}, flags: [], status: 'active', startedAt: now, deadline: now + EXAM_MS };
    learning.importSession(state);
    save(); screen = 'session'; render(); window.scrollTo(0, 0);
  }
  function current() { return state ? byId.get(state.ids[state.index]) : null; }
  function answered(qid) { return Object.hasOwn(state.answers, qid) || Object.hasOwn(state.grades, qid); }
  function answeredCount() { return state.ids.filter(answered).length; }
  function result() {
    let correct = 0, wrong = 0, unanswered = 0;
    for (const id of state.ids) {
      const q = byId.get(id);
      if (!answered(id)) { unanswered++; continue; }
      const good = q.kind === 'choice' ? state.answers[id] === q.answer : state.grades[id] === true;
      good ? correct++ : wrong++;
    }
    return { correct, wrong, unanswered };
  }
  function finish() {
    if (!state || state.status !== 'active') return;
    state.status = 'finished'; state.finishedAt = Date.now();
    if (state.mode === 'exam') state.finishedAt = Math.min(state.finishedAt, state.deadline);
    learning.importSession(state);
    save(); if (dialog.open) dialog.close();
    screen = state.mode === 'exam' ? 'result' : 'complete';
    render(); window.scrollTo(0, 0);
  }
  function checkDeadline() {
    if (state?.mode === 'exam' && state.status === 'active' && Date.now() >= state.deadline) { finish(); return true; }
    const pending = read(EXAM_STORAGE);
    if (pending?.status === 'active' && Date.now() >= pending.deadline) {
      pending.status = 'finished'; pending.finishedAt = pending.deadline;
      learning.importSession(pending);
      try { localStorage.setItem(EXAM_STORAGE, JSON.stringify(pending)); } catch {}
    }
    return false;
  }
  function selectAnswer(index) {
    if (!state || state.status !== 'active' || checkDeadline()) return;
    const q = current();
    if (q.kind !== 'choice' || index < 0 || index > 3) return;
    if (state.mode === 'practice' && answered(q.id)) return;
    state.answers[q.id] = index;
    if (state.mode === 'practice') learning.record(q.id, index === q.answer, learning.eventId(state, q.id));
    save(); render();
  }
  function move(delta) {
    if (!state || checkDeadline()) return;
    const next = state.index + delta;
    if (next >= state.ids.length) {
      if (state.mode === 'practice') finish();
      else askSubmit();
      return;
    }
    state.index = Math.max(0, next); save(); render();
    window.scrollTo({ top: 0, behavior: 'auto' });
  }
  function sourceMarkup(q) {
    const refs = q.references || [];
    return `<div class="source"><details><summary>Nguồn</summary><span>${esc(q.source)}${q.sourceQuestion ? ` · Câu ${q.sourceQuestion}` : ''}${q.page ? ` · Trang ${q.page}` : ''}</span>${refs.map(([label, url]) => `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`).join('')}</details></div>`;
  }
  function choices(q, review = false) {
    const selected = state.answers[q.id];
    const show = review || state.mode === 'practice' && answered(q.id);
    return `<div class="option-list">${q.options.map((option, i) => {
      let status = selected === i ? ' selected' : '';
      if (show) {
        status = ' locked';
        if (i === q.answer) status += ' correct';
        else if (selected === i) status += ' wrong';
      }
      return `<button type="button" class="option${status}" data-answer="${i}" ${show ? 'aria-disabled="true"' : ''} aria-pressed="${selected === i}"><span class="option-letter">${'ABCD'[i]}</span><span>${esc(option)}</span>${show && (i === q.answer || i === selected) ? `<span class="answer-icon">${svg(i === q.answer ? 'check' : 'cross')}</span>` : ''}</button>`;
    }).join('')}</div>`;
  }
  function explanation(q, review = false) {
    const good = state.answers[q.id] === q.answer;
    const verdict = !answered(q.id) ? 'Chưa trả lời' : good ? 'Đúng' : 'Sai';
    return `<div class="feedback" aria-live="polite"><p class="verdict ${good ? 'correct' : 'wrong'}">${verdict}</p><h3>Giải thích</h3><p>${esc(q.explanation)}</p>${sourceMarkup(q)}</div>`;
  }
  function renderHeader() {
    if (sharedTopic) {
      header.innerHTML = screen === 'home' ? '' : `<button class="text-button" data-action="home">${svg('home')}<span>Trang chủ</span></button>`;
      return;
    }
    const ongoingExam = read(EXAM_STORAGE);
    const resumeButton = screen === 'home'
      ? ongoingExam?.status === 'active' ? '<button class="resume-button" data-action="resume-exam">Tiếp tục thi thử</button>' : state?.status === 'active' ? '<button class="resume-button" data-action="resume">Tiếp tục</button>' : ''
      : `<button class="text-button" data-action="home">${svg('home')}<span>Trang chủ</span></button>`;
    header.innerHTML = `<div class="nav-links"><button class="text-button ${screen === 'progress' ? 'nav-active' : ''}" data-action="progress">Tiến độ</button><button class="text-button ${screen === 'summary' ? 'nav-active' : ''}" data-action="summary">Tóm tắt</button></div>${resumeButton}`;
  }
  function home() {
    if (sharedTopic) return `<div class="home"><p class="eyebrow">Lịch sử Đảng Cộng sản Việt Nam</p><h1>${esc(sharedTopic.name)}</h1><div class="modes single-mode">
      <button class="mode featured" data-action="mixed"><span class="mode-icon">${svg('book')}</span><h2>Ôn luyện</h2><p>${questions.length} câu</p></button>
    </div></div>`;
    return `<div class="home"><p class="eyebrow">Lịch sử Đảng Cộng sản Việt Nam</p><h1>Ôn tập</h1><div class="modes">
      <button class="mode featured" data-action="topics"><span class="mode-icon">${svg('topics')}</span><h2>Học theo chủ đề</h2><p>${topics.length} chủ đề</p></button>
      <button class="mode" data-action="mixed"><span class="mode-icon">${svg('mix')}</span><h2>Học trộn tất cả chủ đề</h2><p>${questions.length} câu</p></button>
      <button class="mode" data-action="exam-setup"><span class="mode-icon">${svg('exam')}</span><h2>Thi thử</h2><p>50 câu · 50 phút</p></button>
      <button class="mode" data-action="review-saved"><span class="mode-icon">${svg('flag')}</span><h2>Ôn câu sai và có sao</h2><p>${learning.pool('wrong-starred').length} câu</p></button>
    </div></div>`;
  }
  function topicsPage() {
    return `<div class="page-head"><div><h1>Học theo chủ đề</h1></div></div><div class="topics">${topics.map(t => {
      const pool = questions.filter(q => q.topic === t.id);
      const stats = learning.stats(pool);
      return `<button class="topic-card" data-topic="${esc(t.id)}"><h2>${esc(t.name)}</h2><p>${pool.length} câu${stats.learned ? ` · Đã học ${stats.learned}` : ''}</p></button>`;
    }).join('')}</div>`;
  }
  function examSetup() {
    const savedExam = read(EXAM_STORAGE);
    const ongoing = savedExam?.status === 'active';
    return `<section class="setup"><span class="big-icon">${svg('exam')}</span><h1>Thi thử</h1><div class="exam-specs"><div><strong>50</strong><span>câu</span></div><div><strong>50</strong><span>phút</span></div></div><button class="button primary" data-action="${ongoing ? 'resume-exam' : 'start-exam'}">${ongoing ? 'Tiếp tục' : 'Bắt đầu'}</button>${savedExam?.status === 'finished' ? '<div class="result-actions"><button class="button secondary" data-action="resume-exam">Kết quả thi thử</button></div>' : ''}</section>`;
  }
  function congressPage() {
    const all = questions.filter(q => q.topic === 'dai-hoi');
    return `<div class="page-head"><h1>Đại hội Đảng</h1></div><div class="topics"><button class="topic-card congress-all" data-congress="all"><h2>Tất cả các đại hội</h2><p>${all.length} câu</p></button>${congresses.map(r => {
      const count = all.filter(q => q.congresses.includes(r)).length;
      return `<button class="topic-card" data-congress="${r}" ${count ? '' : 'disabled'}><h2>Đại hội ${r}</h2><p>${count} câu</p></button>`;
    }).join('')}</div>`;
  }
  function timerText() {
    const seconds = Math.max(0, Math.ceil((state.deadline - Date.now()) / 1000));
    return `${Math.floor(seconds / 60).toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`;
  }
  function progressRows(groups) {
    return groups.map(({ name, pool }) => {
      const s = learning.stats(pool);
      return `<div class="progress-row"><div><strong>${esc(name)}</strong><span>Đã học ${s.learned} / ${s.total}</span><progress value="${s.learned}" max="${s.total || 1}" aria-label="${esc(name)}"></progress></div><div><strong>${s.accuracy == null ? '—' : s.accuracy + '%'}</strong><span>Trắc nghiệm · ${s.choiceCorrect} / ${s.choiceAttempts} lượt đúng</span></div><div><strong>${pool.filter(q => learning.get(q.id).flagged).length}</strong><span>Đã đánh dấu sao</span></div></div>`;
    }).join('');
  }
  function progressPage() {
    const s = learning.stats();
    const need = new Set(['wrong', 'flagged', 'due'].flatMap(f => learning.pool(f).map(q => q.id))).size;
    return `<div class="page-head"><h1>Tiến độ học tập</h1></div><div class="stats-grid"><section><strong>${s.learned} / ${s.total}</strong><span>Đã học</span></section><section><strong>${s.accuracy == null ? '—' : s.accuracy + '%'}</strong><span>Tỉ lệ đúng trắc nghiệm</span><small>${s.choiceCorrect} / ${s.choiceAttempts} lượt trả lời</small></section><section><strong>${learning.pool('flagged').length}</strong><span>Đã đánh dấu sao</span></section><button data-action="review"><strong>${need}</strong><span>Câu cần ôn</span></button></div><section class="progress-table">${progressRows(topics.map(t => ({ name: t.name, pool: questions.filter(q => q.topic === t.id) })))}</section>${congresses.length ? `<details class="congress-progress"><summary>Đại hội I–XIV</summary><section class="progress-table">${progressRows(congresses.map(r => ({ name: `Đại hội ${r}`, pool: questions.filter(q => q.topic === 'dai-hoi' && q.congresses.includes(r)) })))}</section></details>` : ''}`;
  }
  function reviewPage() {
    const pool = learning.pool(reviewMode);
    return `<div class="page-head"><h1>Ôn lại</h1>${pool.length ? '<button class="button primary" data-action="start-review">Bắt đầu</button>' : ''}</div><div class="review-tabs">${Object.entries(reviewNames).map(([id, name]) => `<button class="filter ${id === reviewMode ? 'active' : ''}" data-review="${id}">${name} <span>${learning.pool(id).length}</span></button>`).join('')}</div>${pool.length ? `<div class="saved-questions">${pool.map((q, i) => {
      const r = learning.get(q.id);
      return `<div class="saved-question"><button class="saved-open" data-review-index="${i}"><span class="small-muted">${esc(topicName(q.topic))}${q.kind === 'card' ? ' · Thẻ ghi nhớ' : ''}</span><span>${esc(q.question)}</span><small>${reviewMode === 'cards' || reviewMode === 'due' ? r.dueAt ? `Ôn lại: ${esc(new Date(r.dueAt).toLocaleString('vi-VN'))}` : 'Chưa học' : `${r.wrong || 0} lần sai`}</small></button><button class="flag-button ${r.flagged ? 'active' : ''}" data-toggle-flag="${q.id}" aria-label="${r.flagged ? 'Bỏ sao' : 'Đánh dấu sao'}" aria-pressed="${!!r.flagged}">${svg('flag')}</button></div>`;
    }).join('')}</div>` : '<p class="empty">0 câu</p>'}`;
  }
  function summaryPage() {
    const items = summaries[summaryTab];
    const allOpen = items.every(item => summaryDetailsOpen.has(`${summaryTab}:${item.id}`));
    return `<div class="page-head summary-page-head"><h1>Tóm tắt</h1><button class="text-button" data-action="summary-expand" aria-expanded="${allOpen}">${allOpen ? 'Thu gọn tất cả' : 'Mở rộng tất cả'}</button></div>
      ${Object.values(summaries).filter(items => items.length).length > 1 ? `<div class="summary-tabs" role="group" aria-label="Nội dung tóm tắt">${[['stages', 'Giai đoạn'], ['congresses', 'Đại hội Đảng']].filter(([id]) => summaries[id].length).map(([id, name]) => `<button class="filter ${summaryTab === id ? 'active' : ''}" data-summary-tab="${id}" aria-pressed="${summaryTab === id}">${name}</button>`).join('')}</div>` : ''}
      <div class="summary-grid">${items.map(item => `<article class="summary-card" data-summary-id="${esc(item.id)}">
        <div class="summary-heading"><h2>${esc(item.title)}</h2><span>${esc(item.period)}</span></div>
        ${item.subtitle ? `<p class="summary-subtitle">${esc(item.subtitle)}</p>` : ''}
        <div class="summary-keywords">${item.keywords.map(word => `<span>${esc(word)}</span>`).join('')}</div>
        <ul>${item.points.map(point => `<li>${esc(point)}</li>`).join('')}</ul>
        <details class="summary-details" data-summary-detail="${summaryTab}:${esc(item.id)}" ${summaryDetailsOpen.has(`${summaryTab}:${item.id}`) ? 'open' : ''}><summary>Nội dung chi tiết</summary><div class="summary-detail-body">${item.details.map(section => `<section><h3>${esc(section.heading)}</h3><ul>${section.items.map(point => `<li>${esc(point)}</li>`).join('')}</ul></section>`).join('')}</div></details>
        <p class="summary-compare"><strong>Phân biệt</strong>${esc(item.compare)}</p>
        <div class="summary-footer"><button class="text-button" data-summary-practice="${esc(item.id)}">${item.congress ? `Luyện Đại hội ${esc(item.congress)}` : `Luyện chủ đề · ${esc(topicName(item.topic))}`}</button><details class="summary-sources"><summary>Nguồn</summary>${item.references.map(([label, url]) => `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`).join('')}</details></div>
      </article>`).join('')}</div>`;
  }
  function isFlagged(id) { return !!learning.get(id).flagged; }
  function toggleFlag(id) {
    const flag = !isFlagged(id);
    learning.setFlag(id, flag);
    if (state?.ids.includes(id)) { state.flags = flag ? [...new Set([...state.flags, id])] : state.flags.filter(x => x !== id); save(); }
    render();
  }
  function ratingButtons(q) {
    if (answered(q.id)) return `<p class="small-muted">${['Chưa thuộc', 'Còn mơ hồ', 'Đã thuộc'][state.ratings[q.id] ?? (state.grades[q.id] ? 2 : 0)]} · Ôn lại: ${esc(new Date(learning.get(q.id).dueAt).toLocaleString('vi-VN'))}</p>`;
    return `<div class="memory-buttons">${['Chưa thuộc', 'Còn mơ hồ', 'Đã thuộc'].map((label, quality) => `<button class="button secondary ${quality === 2 ? 'remembered' : ''}" data-rating="${quality}" ${quality !== 1 ? `data-grade="${quality === 2}"` : ''}><span>${label}</span><small>${quality === 0 ? '10 phút' : quality === 1 ? '1 ngày' : learning.interval(q.id, quality).days + ' ngày'}</small></button>`).join('')}</div>`;
  }
  function questionPanel() {
    const q = current();
    const isExam = state.mode === 'exam';
    const revealed = state.revealed[q.id];
    const flag = isFlagged(q.id);
    let content;
    if (q.kind === 'choice') content = choices(q) + (!isExam && answered(q.id) ? explanation(q) : '');
    else content = `<span class="card-label">Thẻ ghi nhớ</span>
      <button type="button" class="flashcard ${revealed ? 'is-flipped' : ''}" data-action="reveal" aria-label="Lật thẻ" aria-describedby="${revealed ? 'flashcard-back-content' : 'flashcard-front-content'}" aria-pressed="${!!revealed}" title="${revealed ? 'Xem câu hỏi' : 'Xem đáp án'}">
        <span class="flashcard-inner">
          <span class="flashcard-face flashcard-front" id="flashcard-front-content" aria-hidden="${!!revealed}"><span class="flashcard-label">Câu hỏi</span><span class="flashcard-question">${esc(q.question)}</span><span class="flashcard-hint">${svg('mix')} Lật thẻ</span></span>
          <span class="flashcard-face flashcard-back" id="flashcard-back-content" aria-hidden="${!revealed}"><span class="flashcard-label">Đáp án</span><span class="memory-answer">${esc(q.textAnswer)}</span><span class="flashcard-hint">${svg('mix')} Lật thẻ</span></span>
        </span>
      </button>
      <div class="flashcard-details" ${revealed ? '' : 'hidden'}><div class="feedback">${q.explanation !== q.textAnswer ? `<h3>Giải thích</h3><p>${esc(q.explanation)}</p>` : ''}${sourceMarkup(q)}</div>${ratingButtons(q)}</div>`;
    return `<article class="question-panel"><div class="question-top"><span class="question-count">Câu ${state.index + 1} / ${state.ids.length}</span><button class="flag-button ${flag ? 'active' : ''}" data-action="flag" aria-pressed="${flag}">${svg('flag')}<span>${flag ? 'Bỏ sao' : 'Đánh dấu sao'}</span></button></div>
      <div class="question-content">${q.kind === 'choice' ? `<h2 class="question-text">${esc(q.question)}</h2>` : ''}${content}</div><div class="progress-track"><span style="width:${(state.index + 1) / state.ids.length * 100}%"></span></div>
      <div class="question-footer"><button class="button secondary" data-action="prev" ${state.index === 0 ? 'disabled' : ''}>Câu trước</button><button class="button primary" data-action="next">${state.index === state.ids.length - 1 ? isExam ? 'Nộp bài' : 'Kết quả' : 'Câu tiếp'}</button></div></article>`;
  }
  function sidebar() {
    const exam = state.mode === 'exam';
    return `<aside class="sidebar"><section class="side-card"><details class="question-map" ${navOpen ? 'open' : ''}><summary>Câu hỏi <span aria-hidden="true">${svg('chevron')}</span></summary><div class="number-grid">${state.ids.map((id, i) => {
      const q = byId.get(id), done = answered(id), good = q.kind === 'choice' ? state.answers[id] === q.answer : state.grades[id];
      const flag = isFlagged(id);
      return `<button class="number-button ${i === state.index ? 'current' : ''} ${done ? 'answered' : ''} ${!exam && done ? good ? 'right' : 'incorrect' : ''} ${flag ? 'flagged' : ''}" data-jump="${i}" aria-label="Câu ${i + 1}${done ? ', đã trả lời' : ', chưa trả lời'}${flag ? ', đã đánh dấu sao' : ''}" ${i === state.index ? 'aria-current="step"' : ''}>${i + 1}${flag ? svg('flag') : ''}</button>`;
    }).join('')}</div></details><p class="side-count">Đã trả lời ${answeredCount()} / ${state.ids.length}</p>${exam ? '<button class="button primary" data-action="submit">Nộp bài</button>' : ''}</section></aside>`;
  }
  function session() {
    const isExam = state.mode === 'exam';
    const q = current();
    return `<div class="session-head"><div><h1>${isExam ? 'Thi thử' : state.label ? esc(state.label) : state.congress ? `Đại hội ${esc(state.congress)}` : state.topic ? esc(topicName(state.topic)) : 'Học trộn tất cả chủ đề'}</h1><div class="topic-line">${isExam || !state.topic ? esc(topicName(q.topic)) : `${state.ids.length} câu`}</div></div>${isExam ? `<div class="session-tools"><div class="timer" id="timer" role="timer" aria-label="Thời gian còn lại">${svg('clock')}<span>${timerText()}</span></div></div>` : ''}</div><div class="study-layout">${questionPanel()}${sidebar()}</div>`;
  }
  function reviewQuestion(q, index) {
    const good = q.kind === 'choice' ? state.answers[q.id] === q.answer : state.grades[q.id] === true;
    const status = !answered(q.id) ? 'blank' : good ? 'right' : 'wrong';
    return `<details class="review-question" data-result="${status}"><summary><span class="review-dot ${status}">${index + 1}</span><span>${esc(q.question)}</span></summary>${choices(q, true)}${explanation(q, true)}</details>`;
  }
  function resultsPage() {
    const r = result();
    const seconds = Math.max(0, Math.floor((state.finishedAt - state.startedAt) / 1000));
    return `<div class="result"><section class="result-top"><div class="result-title"><h1>Kết quả thi thử</h1><div class="score">${(r.correct / state.ids.length * 10).toFixed(1)}<small> / 10</small></div></div><div class="result-stats"><div><strong>${r.correct}</strong><span>Đúng</span></div><div><strong>${r.wrong}</strong><span>Sai</span></div><div><strong>${r.unanswered}</strong><span>Chưa trả lời</span></div><div><strong>${Math.floor(seconds / 60)}:${(seconds % 60).toString().padStart(2, '0')}</strong><span>Thời gian</span></div></div><div class="result-actions"><button class="button primary" data-action="retry-exam">Thi thử lại</button><button class="button secondary" data-action="home">Trang chủ</button></div></section><div class="result-filters" aria-label="Lọc câu trả lời"><button class="filter ${reviewFilter === 'all' ? 'active' : ''}" data-filter="all">Tất cả</button><button class="filter ${reviewFilter === 'wrong' ? 'active' : ''}" data-filter="wrong">Câu sai</button><button class="filter ${reviewFilter === 'blank' ? 'active' : ''}" data-filter="blank">Chưa trả lời</button></div><div class="review-list">${state.ids.map((id, index) => reviewQuestion(byId.get(id), index)).join('')}</div><p id="empty-filter" class="empty hidden">0 câu</p></div>`;
  }
  function completePage() {
    const r = result();
    return `<section class="completion"><h1>Kết quả ôn luyện</h1><div class="score">${r.correct}<small> / ${state.ids.length}</small></div><p class="small-muted">Đúng / Đã nhớ</p><div class="result-stats"><div><strong>${r.wrong}</strong><span>Sai / Chưa nhớ</span></div><div><strong>${r.unanswered}</strong><span>Chưa trả lời</span></div></div><div class="result-actions"><button class="button primary" data-action="retry-practice">Học lại</button><button class="button secondary" data-action="topics">Chủ đề</button></div></section>`;
  }
  function sessionWrong() { return state.ids.map(id => byId.get(id)).filter(q => answered(q.id) && (q.kind === 'choice' ? state.answers[q.id] !== q.answer : !state.grades[q.id])); }
  function applyFilter() {
    let count = 0;
    app.querySelectorAll('[data-result]').forEach(row => {
      const show = reviewFilter === 'all' || row.dataset.result === reviewFilter;
      row.classList.toggle('hidden', !show);
      if (show) count++;
    });
    document.querySelector('#empty-filter')?.classList.toggle('hidden', count !== 0);
  }
  function render() {
    clearInterval(tickHandle);
    if (sharedTopic && !['home', 'session', 'complete'].includes(screen)) screen = 'home';
    if (!state && ['session', 'complete', 'result'].includes(screen)) screen = 'home';
    const views = { home, topics: topicsPage, congresses: congressPage, 'exam-setup': examSetup, session, result: resultsPage, complete: completePage, progress: progressPage, review: reviewPage, summary: summaryPage };
    renderHeader(); app.innerHTML = (views[screen] || home)();
    const grid = app.querySelector('.number-grid'), active = grid?.querySelector('.current');
    if (grid && active && navOpen) grid.scrollTop = Math.max(0, active.offsetTop - grid.offsetTop - grid.clientHeight / 2 + active.clientHeight / 2);
    if (!sharedTopic && ['result', 'complete'].includes(screen) && sessionWrong().length) app.querySelector('.result-actions').insertAdjacentHTML('beforeend', '<button class="button secondary" data-action="session-wrong">Ôn câu sai</button>');
    document.title = screen === 'session' && state?.mode === 'exam' ? `${timerText()} · Thi thử · Lịch sử Đảng` : sharedTopic ? `${sharedTopic.name} · Lịch sử Đảng` : 'Lịch sử Đảng';
    if (screen === 'result') applyFilter();
    // A single timer remains active even when the learner returns to the homepage.
    if ((state?.mode === 'exam' && state.status === 'active') || read(EXAM_STORAGE)?.status === 'active') {
      tickHandle = setInterval(() => {
        if (checkDeadline()) return;
        const timer = document.querySelector('#timer');
        if (timer) {
          timer.querySelector('span').textContent = timerText();
          timer.classList.toggle('urgent', state.deadline - Date.now() < 5 * 60 * 1000);
          document.title = `${timerText()} · Thi thử · Lịch sử Đảng`;
        }
      }, 250);
    }
  }
  function askSubmit() {
    if (!state || state.mode !== 'exam' || state.status !== 'active' || checkDeadline()) return;
    const remaining = state.ids.length - answeredCount();
    document.querySelector('#dialog-description').textContent = remaining ? `Còn ${remaining} câu chưa trả lời.` : `Đã trả lời ${state.ids.length} / ${state.ids.length} câu.`;
    dialog.showModal();
  }
  function goHome() { screen = 'home'; render(); window.scrollTo(0, 0); }
  function resume() {
    if (!state || checkDeadline()) return;
    save();
    screen = state.status === 'finished' ? state.mode === 'exam' ? 'result' : 'complete' : 'session'; render(); window.scrollTo(0, 0);
  }
  document.addEventListener('click', event => {
    const el = event.target.closest('button'); if (!el) return;
    if (el.hasAttribute('data-answer')) {
      if (screen === 'session') selectAnswer(Number(el.dataset.answer)); return;
    }
    if (el.dataset.topic) {
      if (el.dataset.topic === 'dai-hoi') { screen = 'congresses'; render(); window.scrollTo(0, 0); }
      else startPractice(el.dataset.topic);
      return;
    }
    if (el.dataset.congress) { startPractice('dai-hoi', el.dataset.congress === 'all' ? null : el.dataset.congress); return; }
    if (el.hasAttribute('data-jump') && screen === 'session') {
      if (checkDeadline()) return;
      state.index = Number(el.dataset.jump); save(); render(); window.scrollTo(0, 0); return;
    }
    if (el.hasAttribute('data-rating') && screen === 'session') {
      const q = current(); if (q.kind !== 'card' || !state.revealed[q.id] || answered(q.id)) return;
      const quality = Number(el.dataset.rating);
      state.ratings[q.id] = quality; state.grades[q.id] = quality === 2;
      learning.rate(q.id, quality, learning.eventId(state, q.id)); save(); render(); return;
    }
    if (el.dataset.filter) { reviewFilter = el.dataset.filter; render(); return; }
    if (el.dataset.review) { reviewMode = el.dataset.review; render(); return; }
    if (el.hasAttribute('data-review-index')) { startPractice(null, null, learning.pool(reviewMode), reviewNames[reviewMode], Number(el.dataset.reviewIndex)); return; }
    if (el.dataset.toggleFlag) { toggleFlag(el.dataset.toggleFlag); return; }
    if (el.dataset.summaryTab && summaries[el.dataset.summaryTab]?.length) { summaryTab = el.dataset.summaryTab; render(); return; }
    if (el.dataset.summaryPractice) {
      const item = summaries[summaryTab].find(item => item.id === el.dataset.summaryPractice);
      if (item) startPractice(item.topic, item.congress || null); return;
    }
    const action = el.dataset.action;
    if (action === 'summary-expand' && screen === 'summary') {
      const keys = summaries[summaryTab].map(item => `${summaryTab}:${item.id}`);
      const close = keys.every(key => summaryDetailsOpen.has(key));
      keys.forEach(key => close ? summaryDetailsOpen.delete(key) : summaryDetailsOpen.add(key));
      render();
    }
    if (['progress', 'review', 'summary'].includes(action)) { learning.refresh(); screen = action; render(); window.scrollTo(0, 0); }
    if (action === 'review-saved') { learning.refresh(); reviewMode = 'wrong-starred'; screen = 'review'; render(); window.scrollTo(0, 0); }
    if (action === 'start-review') startPractice(null, null, learning.pool(reviewMode), reviewNames[reviewMode]);
    if (action === 'session-wrong') startPractice(null, null, sessionWrong(), 'Câu sai');
    if (action === 'home') goHome();
    if (action === 'topics') { if (sharedTopic) goHome(); else { screen = 'topics'; render(); window.scrollTo(0, 0); } }
    if (action === 'mixed') {
      if (sharedTopic && state?.mode === 'practice' && state.status === 'active') resume();
      else startPractice(sharedTopic?.id || null);
    }
    if (action === 'exam-setup') { screen = 'exam-setup'; render(); }
    if (action === 'start-exam' || action === 'retry-exam') startExam();
    if (action === 'retry-practice') startPractice(state.topic, state.congress, state.label ? shuffled(state.ids.map(id => byId.get(id))) : null, state.label);
    if (action === 'resume') resume();
    if (action === 'resume-exam') { state = read(EXAM_STORAGE); resume(); }
    if (action === 'next') move(1);
    if (action === 'prev') move(-1);
    if (action === 'submit') askSubmit();
    if (action === 'reveal' && screen === 'session' && state?.status === 'active') {
      const q = current(); if (q.kind !== 'card' || checkDeadline()) return;
      const back = !state.revealed[q.id]; state.revealed[q.id] = back; save();
      // Keep the card mounted so the flip animates and keyboard focus stays on it.
      el.classList.toggle('is-flipped', back);
      el.setAttribute('aria-pressed', String(back));
      el.setAttribute('aria-describedby', back ? 'flashcard-back-content' : 'flashcard-front-content');
      el.title = back ? 'Xem câu hỏi' : 'Xem đáp án';
      el.querySelector('.flashcard-front').setAttribute('aria-hidden', String(back));
      el.querySelector('.flashcard-back').setAttribute('aria-hidden', String(!back));
      app.querySelector('.flashcard-details').hidden = !back;
    }
    if (action === 'flag') toggleFlag(current().id);
  });
  document.addEventListener('toggle', event => {
    if (!event.target.isConnected) return;
    if (event.target.matches('.summary-details')) {
      const key = event.target.dataset.summaryDetail;
      event.target.open ? summaryDetailsOpen.add(key) : summaryDetailsOpen.delete(key);
      const allOpen = summaries[summaryTab].every(item => summaryDetailsOpen.has(`${summaryTab}:${item.id}`));
      const button = app.querySelector('[data-action="summary-expand"]');
      if (button) {
        button.textContent = allOpen ? 'Thu gọn tất cả' : 'Mở rộng tất cả';
        button.setAttribute('aria-expanded', String(allOpen));
      }
      return;
    }
    if (!event.target.matches('.question-map') || !event.target.isConnected) return;
    navOpen = event.target.open;
    try { localStorage.setItem(storageKey('lsd-ui-v1'), JSON.stringify({ navOpen })); } catch {}
  }, true);
  document.querySelector('.brand').addEventListener('click', e => { e.preventDefault(); goHome(); });
  document.querySelector('#cancel-dialog').addEventListener('click', () => dialog.close());
  document.querySelector('#confirm-submit').addEventListener('click', finish);
  document.addEventListener('keydown', e => {
    if (screen !== 'session' || dialog.open || e.altKey || e.ctrlKey || e.metaKey || ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'A', 'SUMMARY'].includes(document.activeElement.tagName)) return;
    if (/^[1-4]$/.test(e.key)) { e.preventDefault(); selectAnswer(Number(e.key) - 1); }
    if (e.key === 'Enter' && answered(current().id)) { e.preventDefault(); move(1); }
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkDeadline(); });
  window.addEventListener('storage', e => {
    if (e.key === storageKey(learning.key)) { learning.refresh(); render(); return; }
    if (e.key !== STORAGE) return;
    state = read();
    if (!checkDeadline()) {
      if (state?.status === 'finished' && screen === 'session') screen = state.mode === 'exam' ? 'result' : 'complete';
      render();
    }
  });
  [state, read(EXAM_STORAGE)].filter(Boolean).sort((a, b) => (a.finishedAt || a.startedAt) - (b.finishedAt || b.startedAt)).forEach(s => learning.importSession(s));
  if (!checkDeadline()) render();
})();
