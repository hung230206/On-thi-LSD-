(() => {
  'use strict';
  const { topics, questions, congresses } = window.QUESTION_BANK;
  const byId = new Map(questions.map(q => [q.id, q]));
  const app = document.querySelector('#app');
  const header = document.querySelector('#header-actions');
  const dialog = document.querySelector('#confirm-dialog');
  const STORAGE = 'lsd-study-v1';
  const EXAM_STORAGE = 'lsd-exam-v1';
  const EXAM_SIZE = 50;
  const EXAM_MS = 50 * 60 * 1000;
  const icons = {
    topics: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    mix: '<path d="M4 6h3c5 0 5 12 10 12h3M4 18h3c2.4 0 3.5-2.6 4.5-5M14 8c1-1.3 1.8-2 3-2h3"/><path d="m17 3 3 3-3 3m0 6 3 3-3 3"/>',
    exam: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 3h6v4H9zm0 9h6m-6 4h4"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    home: '<path d="m3 10 9-7 9 7v10H3V10Z"/><path d="M9 20v-7h6v7"/>',
    flag: '<path d="M5 21V4m0 0c5-4 9 4 14 0v9c-5 4-9-4-14 0"/>',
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
  let tickHandle;
  function read(key = STORAGE) {
    try {
      const saved = JSON.parse(localStorage.getItem(key));
      if (!saved || !Array.isArray(saved.ids) || !saved.ids.length || saved.ids.some(id => !byId.has(id))) return null;
      if (!['exam', 'practice'].includes(saved.mode) || !['active', 'finished'].includes(saved.status)) return null;
      if (!saved.answers || typeof saved.answers !== 'object' || !saved.revealed || !saved.grades || !Array.isArray(saved.flags)) return null;
      saved.index = Math.max(0, Math.min(saved.ids.length - 1, Number(saved.index) || 0));
      if (saved.mode === 'exam' && (!Number.isFinite(saved.deadline) || saved.ids.length !== EXAM_SIZE || new Set(saved.ids).size !== EXAM_SIZE)) return null;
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
  function startPractice(topic = null, congress = null) {
    const pool = questions.filter(q => (!topic || q.topic === topic) && (!congress || q.congresses.includes(congress)));
    if (!pool.length) return;
    state = { mode: 'practice', topic, congress, ids: shuffled(pool).map(q => q.id), index: 0, answers: {}, grades: {}, revealed: {}, flags: [], status: 'active', startedAt: Date.now() };
    save(); screen = 'session'; render(); window.scrollTo(0, 0);
  }
  function startExam() {
    const pool = questions.filter(q => q.kind === 'choice');
    if (pool.length < EXAM_SIZE) return;
    const now = Date.now();
    state = { mode: 'exam', topic: null, ids: shuffled(pool).slice(0, EXAM_SIZE).map(q => q.id), index: 0, answers: {}, grades: {}, revealed: {}, flags: [], status: 'active', startedAt: now, deadline: now + EXAM_MS };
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
    save(); if (dialog.open) dialog.close();
    screen = state.mode === 'exam' ? 'result' : 'complete';
    render(); window.scrollTo(0, 0);
  }
  function checkDeadline() {
    if (state?.mode === 'exam' && state.status === 'active' && Date.now() >= state.deadline) { finish(); return true; }
    return false;
  }
  function selectAnswer(index) {
    if (!state || state.status !== 'active' || checkDeadline()) return;
    const q = current();
    if (q.kind !== 'choice' || index < 0 || index > 3) return;
    if (state.mode === 'practice' && answered(q.id)) return;
    state.answers[q.id] = index;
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
    const ongoingExam = read(EXAM_STORAGE);
    header.innerHTML = screen === 'home'
      ? ongoingExam?.status === 'active' ? '<button class="resume-button" data-action="resume-exam">Tiếp tục thi thử</button>' : state?.status === 'active' ? '<button class="resume-button" data-action="resume">Tiếp tục</button>' : ''
      : `<button class="text-button" data-action="home">${svg('home')}<span>Trang chủ</span></button>`;
  }
  function home() {
    return `<div class="home"><p class="eyebrow">Lịch sử Đảng Cộng sản Việt Nam</p><h1>Ôn tập</h1><div class="modes">
      <button class="mode featured" data-action="topics"><span class="mode-icon">${svg('topics')}</span><h2>Học theo chủ đề</h2><p>${topics.length} chủ đề</p></button>
      <button class="mode" data-action="mixed"><span class="mode-icon">${svg('mix')}</span><h2>Học trộn tất cả chủ đề</h2><p>${questions.length} câu</p></button>
      <button class="mode" data-action="exam-setup"><span class="mode-icon">${svg('exam')}</span><h2>Thi thử</h2><p>50 câu · 50 phút</p></button>
    </div></div>`;
  }
  function topicsPage() {
    return `<div class="page-head"><div><h1>Học theo chủ đề</h1></div></div><div class="topics">${topics.map(t => {
      const pool = questions.filter(q => q.topic === t.id);
      return `<button class="topic-card" data-topic="${esc(t.id)}"><h2>${esc(t.name)}</h2><p>${pool.length} câu</p></button>`;
    }).join('')}</div>`;
  }
  function examSetup() {
    const savedExam = read(EXAM_STORAGE);
    const ongoing = savedExam?.status === 'active';
    return `<section class="setup"><span class="big-icon">${svg('exam')}</span><h1>Thi thử</h1><div class="exam-specs"><div><strong>50</strong><span>câu</span></div><div><strong>50</strong><span>phút</span></div></div><button class="button primary" data-action="${ongoing ? 'resume-exam' : 'start-exam'}">${ongoing ? 'Tiếp tục' : 'Bắt đầu'}</button></section>`;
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
  function questionPanel() {
    const q = current();
    const isExam = state.mode === 'exam';
    const revealed = state.revealed[q.id];
    const flag = state.flags.includes(q.id);
    let content;
    if (q.kind === 'choice') content = choices(q) + (!isExam && answered(q.id) ? explanation(q) : '');
    else content = `<span class="card-label">Thẻ ghi nhớ</span>${revealed
      ? `<div class="feedback"><h3>Đáp án</h3><p class="memory-answer">${esc(q.textAnswer)}</p>${q.explanation !== q.textAnswer ? `<h3>Giải thích</h3><p>${esc(q.explanation)}</p>` : ''}${sourceMarkup(q)}</div>${!answered(q.id) ? '<div class="memory-buttons"><button class="button secondary" data-grade="false">Chưa nhớ</button><button class="button secondary remembered" data-grade="true">Đã nhớ</button></div>' : `<p class="small-muted">${state.grades[q.id] ? 'Đã nhớ' : 'Chưa nhớ'}</p>`}`
      : '<div><button class="button quiet reveal" data-action="reveal">Xem đáp án</button></div>'}`;
    return `<article class="question-panel"><div class="question-top"><span class="question-count">Câu ${state.index + 1} / ${state.ids.length}</span>${isExam ? `<button class="flag-button ${flag ? 'active' : ''}" data-action="flag" aria-pressed="${flag}">${svg('flag')}<span>Đánh dấu</span></button>` : ''}</div>
      <div class="question-content"><h2 class="question-text">${esc(q.question)}</h2>${content}</div><div class="progress-track"><span style="width:${(state.index + 1) / state.ids.length * 100}%"></span></div>
      <div class="question-footer"><button class="button secondary" data-action="prev" ${state.index === 0 ? 'disabled' : ''}>Câu trước</button><button class="button primary" data-action="next">${state.index === state.ids.length - 1 ? isExam ? 'Nộp bài' : 'Kết quả' : 'Câu tiếp'}</button></div></article>`;
  }
  function sidebar() {
    if (state.mode === 'exam') return `<aside class="sidebar"><section class="side-card"><h2>Câu hỏi</h2><div class="number-grid">${state.ids.map((id, i) => `<button class="number-button ${i === state.index ? 'current' : ''} ${answered(id) ? 'answered' : ''} ${state.flags.includes(id) ? 'flagged' : ''}" data-jump="${i}" aria-label="Câu ${i + 1}${answered(id) ? ', đã trả lời' : ', chưa trả lời'}${state.flags.includes(id) ? ', đã đánh dấu' : ''}" ${i === state.index ? 'aria-current="step"' : ''}>${i + 1}</button>`).join('')}</div><p class="side-count">Đã trả lời ${answeredCount()} / ${state.ids.length}</p><button class="button primary" data-action="submit">Nộp bài</button></section></aside>`;
    const r = result();
    return `<aside class="sidebar"><section class="side-card"><h2>Ôn luyện</h2><div class="side-metrics"><div><strong>${answeredCount()}</strong><span>Đã trả lời</span></div><div><strong>${state.ids.length}</strong><span>Tổng số câu</span></div><div><strong>${r.correct}</strong><span>Đúng / Đã nhớ</span></div><div><strong>${r.wrong}</strong><span>Sai / Chưa nhớ</span></div></div></section></aside>`;
  }
  function session() {
    const isExam = state.mode === 'exam';
    const q = current();
    return `<div class="session-head"><div><h1>${isExam ? 'Thi thử' : state.congress ? `Đại hội ${esc(state.congress)}` : state.topic ? esc(topicName(state.topic)) : 'Học trộn tất cả chủ đề'}</h1><div class="topic-line">${isExam || !state.topic ? esc(topicName(q.topic)) : `${state.ids.length} câu`}</div></div>${isExam ? `<div class="session-tools"><div class="timer" id="timer" role="timer" aria-label="Thời gian còn lại">${svg('clock')}<span>${timerText()}</span></div></div>` : ''}</div><div class="study-layout ${isExam ? '' : 'no-sidebar'}">${questionPanel()}${sidebar()}</div>`;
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
    if (!state && ['session', 'complete', 'result'].includes(screen)) screen = 'home';
    const views = { home, topics: topicsPage, congresses: congressPage, 'exam-setup': examSetup, session, result: resultsPage, complete: completePage };
    renderHeader(); app.innerHTML = (views[screen] || home)();
    document.title = screen === 'session' && state?.mode === 'exam' ? `${timerText()} · Thi thử · Lịch sử Đảng` : 'Lịch sử Đảng';
    if (screen === 'result') applyFilter();
    // A single timer remains active even when the learner returns to the homepage.
    if (state?.mode === 'exam' && state.status === 'active') {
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
    if (el.hasAttribute('data-grade') && screen === 'session') {
      const q = current(); if (q.kind !== 'card' || !state.revealed[q.id] || answered(q.id)) return;
      state.grades[q.id] = el.dataset.grade === 'true'; save(); render(); return;
    }
    if (el.dataset.filter) { reviewFilter = el.dataset.filter; render(); return; }
    const action = el.dataset.action;
    if (action === 'home') goHome();
    if (action === 'topics') { screen = 'topics'; render(); window.scrollTo(0, 0); }
    if (action === 'mixed') startPractice();
    if (action === 'exam-setup') { screen = 'exam-setup'; render(); }
    if (action === 'start-exam' || action === 'retry-exam') startExam();
    if (action === 'retry-practice') startPractice(state.topic, state.congress);
    if (action === 'resume') resume();
    if (action === 'resume-exam') { state = read(EXAM_STORAGE); resume(); }
    if (action === 'next') move(1);
    if (action === 'prev') move(-1);
    if (action === 'submit') askSubmit();
    if (action === 'reveal') { const q = current(); state.revealed[q.id] = true; save(); render(); }
    if (action === 'flag') { const id = current().id; state.flags = state.flags.includes(id) ? state.flags.filter(x => x !== id) : [...state.flags, id]; save(); render(); }
  });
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
    if (e.key !== STORAGE) return;
    state = read();
    if (!checkDeadline()) {
      if (state?.status === 'finished' && screen === 'session') screen = state.mode === 'exam' ? 'result' : 'complete';
      render();
    }
  });
  if (!checkDeadline()) render();
})();
