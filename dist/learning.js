(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LearningStore = factory();
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';
  const KEY = 'lsd-learning-v1';
  const DAY = 86400000;
  function create(storage, questions, clock = () => Date.now(), { aliases = {}, retiredQuestions = [] } = {}) {
    const allQuestions = [...questions, ...retiredQuestions];
    const byId = new Map(allQuestions.map(q => [q.id, q]));
    const resolve = id => aliases[id] || id;
    const empty = () => ({ version: 1, questions: {}, events: {}, exams: {}, migrations: {} });
    function load() {
      try {
        const raw = JSON.parse(storage.getItem(KEY));
        if (raw?.version === 1 && raw.questions && raw.events && raw.exams && raw.migrations) {
          for (const q of allQuestions) {
            const r = raw.questions[q.id];
            if (q.convertedFrom === 'card' && r && !Object.hasOwn(r, 'choiceAttempts')) {
              r.choiceAttempts = 0; r.choiceCorrect = 0;
              r.legacyCardAttempts = r.attempts || 0; r.legacyCardCorrect = r.correct || 0;
            }
            if (q.kind === 'choice' && r && !Object.hasOwn(r, 'choiceAttempts')) {
              r.choiceAttempts = r.attempts || 0; r.choiceCorrect = r.correct || 0;
            }
          }
          // Move each old entry once. Event IDs stay unchanged so saved sessions
          // cannot import the same answer again after the question IDs are merged.
          for (const [oldId, keepId] of Object.entries(aliases)) {
            const old = raw.questions[oldId]; if (!old || oldId === keepId) continue;
            const kept = raw.questions[keepId] || {};
            const latest = (old.lastAt ?? -1) > (kept.lastAt ?? -1) ? old : kept;
            const merged = { ...old, ...kept, ...latest, flagged: !!(old.flagged || kept.flagged) };
            for (const key of ['attempts', 'correct', 'wrong', 'choiceAttempts', 'choiceCorrect', 'legacyCardAttempts', 'legacyCardCorrect'])
              merged[key] = (old[key] || 0) + (kept[key] || 0);
            raw.questions[keepId] = merged;
            delete raw.questions[oldId];
          }
          return raw;
        }
      } catch {}
      return empty();
    }
    let data = load();
    try { storage.setItem(KEY, JSON.stringify(data)); } catch {}
    function update(change) {
      data = load();
      const result = change(data);
      try { storage.setItem(KEY, JSON.stringify(data)); } catch {}
      return result;
    }
    function entry(d, id) {
      id = resolve(id);
      return d.questions[id] ||= { attempts: 0, correct: 0, wrong: 0, lastCorrect: null, lastAt: null, flagged: false, rating: null, intervalDays: 0, streak: 0, dueAt: null };
    }
    function recordRaw(d, id, good, eventId, at = clock(), legacyCard = false) {
      if (!byId.has(id) || !eventId || d.events[eventId]) return false;
      const r = entry(d, id);
      if (byId.get(id).kind === 'choice') {
        r.choiceAttempts ??= legacyCard || byId.get(id).convertedFrom === 'card' ? 0 : r.attempts;
        r.choiceCorrect ??= legacyCard || byId.get(id).convertedFrom === 'card' ? 0 : r.correct;
        if (!legacyCard) { r.choiceAttempts++; r.choiceCorrect += good ? 1 : 0; }
      }
      r.attempts++; r.correct += good ? 1 : 0; r.wrong += good ? 0 : 1;
      if (r.lastAt == null || at >= r.lastAt) { r.lastCorrect = !!good; r.lastAt = at; }
      d.events[eventId] = at || 1;
      return true;
    }
    function interval(id, quality) {
      const r = data.questions[resolve(id)];
      if (quality === 0) return { ms: 600000, days: 0, streak: 0 };
      if (quality === 1) return { ms: DAY, days: 1, streak: 0 };
      const days = r?.rating === 2 && r.intervalDays >= 3 ? Math.min(90, Math.max(3, Math.round(r.intervalDays * 2.3))) : 3;
      return { ms: days * DAY, days, streak: (r?.streak || 0) + 1 };
    }
    function rateRaw(d, id, quality, eventId, at = clock(), legacyCard = false) {
      if ((byId.get(id)?.kind !== 'card' && !(legacyCard && byId.get(id)?.convertedFrom === 'card')) || ![0, 1, 2].includes(quality)) return false;
      if (!recordRaw(d, id, quality === 2, eventId, at, legacyCard)) return false;
      const r = entry(d, id);
      if (at < r.lastAt) return true;
      const next = interval(id, quality);
      r.rating = quality; r.intervalDays = next.days; r.streak = next.streak; r.dueAt = at + next.ms;
      return true;
    }
    const sessionId = s => s.id || `${s.mode}-${s.startedAt}`;
    const legacyEventId = (s, id) => sessionId(s) + ':' + id;
    const eventId = (s, id) => legacyEventId(s, id) + (byId.get(id)?.convertedFrom === 'card' ? ':mc-v1' : '');
    function importSession(s) {
      if (!s?.ids?.length) return;
      update(d => {
        const sid = sessionId(s);
        if (!d.migrations[sid]) {
          for (const id of s.flags || []) if (byId.has(id)) entry(d, id).flagged = true;
          d.migrations[sid] = true;
        }
        if (s.mode === 'exam' && s.status !== 'finished') return;
        for (const id of s.ids) {
          const q = byId.get(id); if (!q) continue;
          const at = s.finishedAt || s.startedAt || clock();
          const oldGrades = { ...(s.grades || {}), ...(s.legacyCardGrades || {}) };
          if (q.convertedFrom === 'card' && Object.hasOwn(oldGrades, id))
            rateRaw(d, id, s.ratings?.[id] ?? (oldGrades[id] ? 2 : 0), legacyEventId(s, id), at, true);
          if (q.kind === 'choice' && Number.isInteger(s.answers?.[id]) && s.answers[id] >= 0 && s.answers[id] < 4) recordRaw(d, id, s.answers[id] === q.answer, eventId(s, id), at);
          else if (q.kind === 'card' && Object.hasOwn(s.grades || {}, id)) rateRaw(d, id, s.ratings?.[id] ?? (s.grades[id] ? 2 : 0), eventId(s, id), at);
        }
        if (s.mode === 'exam') d.exams[sid] ||= { at: s.finishedAt, total: s.ids.length, correct: s.ids.filter(id => byId.get(id)?.answer === s.answers[id]).length };
      });
    }
    function get(id) { return { ...(data.questions[resolve(id)] || {}) }; }
    function pool(filter) {
      const now = clock();
      const selected = questions.filter(q => {
        const r = data.questions[q.id];
        if (filter === 'wrong') return r?.attempts > 0 && r.lastCorrect === false;
        if (filter === 'wrong-starred') return r?.lastCorrect === false || !!r?.flagged;
        if (filter === 'frequent') return r?.wrong >= 2;
        if (filter === 'flagged') return !!r?.flagged;
        if (filter === 'due') return q.kind === 'card' && r?.dueAt != null && r.dueAt <= now;
        if (filter === 'cards') return q.kind === 'card';
        return false;
      });
      return selected.sort((a, b) => {
        const ar = data.questions[a.id] || {}, br = data.questions[b.id] || {};
        if (filter === 'due' || filter === 'cards') {
          const rank = r => r.dueAt != null && r.dueAt <= now ? 0 : !r.attempts ? 1 : 2;
          return rank(ar) - rank(br) || (ar.dueAt || 0) - (br.dueAt || 0);
        }
        return (br.wrong || 0) - (ar.wrong || 0) || (br.lastAt || 0) - (ar.lastAt || 0);
      });
    }
    function stats(subset = questions) {
      let learned = 0, choiceAttempts = 0, choiceCorrect = 0, cardsLearned = 0, cardsKnown = 0, wrong = 0;
      for (const q of subset) {
        const r = data.questions[q.id];
        if (!r?.attempts) continue;
        learned++;
        if (r.lastCorrect === false) wrong++;
        if (q.kind === 'choice') { choiceAttempts += r.choiceAttempts ?? (q.convertedFrom === 'card' ? 0 : r.attempts); choiceCorrect += r.choiceCorrect ?? (q.convertedFrom === 'card' ? 0 : r.correct); }
        else { cardsLearned++; if (r.rating === 2) cardsKnown++; }
      }
      return { total: subset.length, learned, choiceAttempts, choiceCorrect, accuracy: choiceAttempts ? Math.round(choiceCorrect / choiceAttempts * 100) : null, cardsLearned, cardsKnown, cardsTotal: subset.filter(q => q.kind === 'card').length, wrong };
    }
    return {
      key: KEY, sessionId, eventId, get, pool, stats,
      refresh() { data = load(); },
      snapshot() { return JSON.parse(JSON.stringify(data)); },
      record(id, good, event) { return update(d => recordRaw(d, id, good, event)); },
      rate(id, quality, event) { return update(d => rateRaw(d, id, quality, event)); },
      interval(id, quality) { return interval(id, quality); },
      setFlag(id, flagged) { if (byId.has(id)) update(d => { entry(d, id).flagged = !!flagged; }); },
      importSession
    };
  }
  return { create, KEY, DAY };
});
