const todayStr = new Date().toISOString().split('T')[0];
document.getElementById('startDate').value = todayStr;

const diff = (a, b) => Math.max(0, Math.round((b - a) / 86400000));
const fmt = d => d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const shift = (d, n) => { const r = new Date(d); r.setDate(r.getDate() + n); return r; };

let latestPlan = null;
let gameState = { subjects: [] };
const GAME_STATE_KEY = 'studyarch_game_state_v1';
const SUBJECTS_KEY = 'studyarch_subjects_v1';
const XP_PER_LEVEL = 120;
const MAX_XP_PER_SUBJECT = 1000;
const BADGE_CATALOG = [
  { id: 'first-step', name: 'First Step', icon: '🌱' },
  { id: 'warrior-7', name: '7 Day Warrior', icon: '🔥' },
  { id: 'revision-beast', name: 'Revision Beast', icon: '🧠' },
  { id: 'rank-hunter', name: 'Rank Hunter', icon: '🏹' },
  { id: 'syllabus-finisher', name: 'Syllabus Finisher', icon: '👑' }
];

function saveGameState() {
  localStorage.setItem(GAME_STATE_KEY, JSON.stringify(gameState));
}

function loadGameState() {
  try {
    const raw = localStorage.getItem(GAME_STATE_KEY);
    if (!raw) return { subjects: [] };
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.subjects)) return { subjects: [] };
    return { subjects: parsed.subjects };
  } catch (e) {
    return { subjects: [] };
  }
}

function clearGameStateStorage() {
  localStorage.removeItem(GAME_STATE_KEY);
  localStorage.removeItem(SUBJECTS_KEY);
}

function playResultsPopAnimation() {
  const el = document.getElementById('results');
  el.classList.remove('results-pop');
  void el.offsetWidth;
  requestAnimationFrame(() => el.classList.add('results-pop'));
}

function normalizeSubjectName(name) {
  return (name || '').toLowerCase().trim();
}

function badgeById(id) {
  return BADGE_CATALOG.find(b => b.id === id);
}

function showBadgeToast(badgeId) {
  const badge = badgeById(badgeId);
  if (!badge) return;
  const wrap = document.getElementById('badgeToastWrap');
  if (!wrap) return;
  const toast = document.createElement('div');
  toast.className = 'badge-toast';
  toast.innerHTML = `
    <span class="badge-toast-ico">${badge.icon}</span>
    <div>
      <div class="badge-toast-title">Badge Unlocked</div>
      <div class="badge-toast-name">${badge.name}</div>
    </div>
  `;
  wrap.appendChild(toast);
  setTimeout(() => {
    if (toast.parentNode) toast.parentNode.removeChild(toast);
  }, 2600);
}

function parseSubjectsInput() {
  const raw = document.getElementById('subjects').value || '';
  localStorage.setItem(SUBJECTS_KEY, raw);
  const subjects = raw
    .split(',')
    .map(s => s.trim())
    .filter(Boolean)
    .slice(0, 8)
    .map((name, idx) => ({
      id: `${name.toLowerCase().replace(/\s+/g, '-')}-${idx}`,
      name,
      xp: 0,
      sessions: 0,
      revisions: 0,
      completion: 0,
      lastStudyDate: null
    }));
  return subjects;
}

function levelFromXP(xp) {
  return Math.floor(xp / XP_PER_LEVEL) + 1;
}

function medalFromCompletion(completion) {
  if (completion >= 100) return { name: 'Diamond', cls: 'gm-diamond' };
  if (completion >= 75) return { name: 'Gold', cls: 'gm-gold' };
  if (completion >= 50) return { name: 'Silver', cls: 'gm-silver' };
  if (completion >= 25) return { name: 'Bronze', cls: 'gm-bronze' };
  return { name: 'Starter', cls: 'gm-starter' };
}

function buildBadges(subj) {
  const badges = [];
  if (subj.sessions >= 1) badges.push('first-step');
  if (subj.sessions >= 7) badges.push('warrior-7');
  if (subj.revisions >= 5) badges.push('revision-beast');
  if (subj.xp >= 500) badges.push('rank-hunter');
  if (subj.completion >= 100) badges.push('syllabus-finisher');
  return badges;
}

function computeGlobalProgress() {
  const subjects = gameState.subjects;
  if (!subjects.length) {
    return {
      totalXP: 0, level: 1, completedSubjects: 0, maxXP: 0, maxLevel: 1, unlockedBadgeIds: []
    };
  }
  const totalXP = subjects.reduce((sum, s) => sum + s.xp, 0);
  const level = levelFromXP(totalXP);
  const completedSubjects = subjects.filter(s => s.completion >= 100).length;
  const maxXP = subjects.length * MAX_XP_PER_SUBJECT;
  const maxLevel = levelFromXP(maxXP);
  const unlockedBadgeIds = Array.from(new Set(subjects.flatMap(buildBadges)));
  return { totalXP, level, completedSubjects, maxXP, maxLevel, unlockedBadgeIds };
}

function renderGameZone() {
  const wrap = document.getElementById('gameZone');
  const subjects = gameState.subjects;
  if (!subjects.length) {
    wrap.innerHTML = `<div class="insight warn"><div class="insight-icon">⚠</div><div>Add comma-separated subjects to unlock subject-wise XP and badges.</div></div>`;
    return;
  }

  const global = computeGlobalProgress();
  document.getElementById('gameStats').innerHTML = `
    <div class="metric neutral">
      <div class="metric-label">Total XP</div>
      <div class="metric-value">${global.totalXP}</div>
      <div class="metric-sub">Across all subjects</div>
    </div>
    <div class="metric good">
      <div class="metric-label">Player Level</div>
      <div class="metric-value">Lv ${global.level}</div>
      <div class="metric-sub">Every ${XP_PER_LEVEL} XP = +1 level</div>
    </div>
    <div class="metric warn">
      <div class="metric-label">Subjects Maxed</div>
      <div class="metric-value">${global.completedSubjects}/${subjects.length}</div>
      <div class="metric-sub">100% completion</div>
    </div>
    <div class="metric neutral">
      <div class="metric-label">Max Level Possible</div>
      <div class="metric-value">Lv ${global.maxLevel}</div>
      <div class="metric-sub">XP cap ${global.maxXP} (${MAX_XP_PER_SUBJECT}/subject)</div>
    </div>
  `;

  const unlocked = new Set(global.unlockedBadgeIds);
  const unlockedCount = BADGE_CATALOG.filter(b => unlocked.has(b.id)).length;
  document.getElementById('badgeCollectionSummary').textContent =
    `Badge Collection (${unlockedCount}/${BADGE_CATALOG.length} unlocked)`;
  document.getElementById('globalBadges').innerHTML = BADGE_CATALOG.map(badge => {
    const isUnlocked = unlocked.has(badge.id);
    return `
      <div class="badge-chip ${isUnlocked ? '' : 'locked'}">
        <span class="badge-chip-ico">${badge.icon}</span>
        <span class="badge-chip-name">${badge.name}</span>
      </div>
    `;
  }).join('');

  wrap.innerHTML = subjects.map(subj => {
    const lvl = levelFromXP(subj.xp);
    const medal = medalFromCompletion(subj.completion);
    const badges = buildBadges(subj);
    const badgeNames = badges.map(id => badgeById(id)?.name).filter(Boolean);
    return `
      <div class="gm-card">
        <div class="gm-head">
          <div>
            <div class="gm-name">${subj.name}</div>
            <div class="gm-meta">Lv ${lvl} / ${levelFromXP(MAX_XP_PER_SUBJECT)} · ${subj.xp}/${MAX_XP_PER_SUBJECT} XP · ${subj.sessions} sessions</div>
          </div>
          <span class="gm-medal ${medal.cls}">${medal.name}</span>
        </div>
        <div class="gm-progress-wrap">
          <div class="gm-progress-label">${subj.completion}% complete</div>
          <div class="gm-progress-track"><div class="gm-progress-fill" style="width:${subj.completion}%"></div></div>
        </div>
        <div class="gm-actions">
          <button class="btn btn-secondary" onclick="logSubjectAction('${subj.id}','study')">+ Study (+10 XP)</button>
          <button class="btn btn-secondary" onclick="logSubjectAction('${subj.id}','revision')">+ Revision (+15 XP)</button>
          <button class="btn btn-secondary" onclick="logSubjectAction('${subj.id}','mock')">+ Mock (+50 XP)</button>
        </div>
        <div class="daily-items">
          ${(badgeNames.length ? badgeNames : ['No badges yet']).map(b => `<span class="daily-item di-test">${b}</span>`).join('')}
        </div>
      </div>
    `;
  }).join('');
}

function logSubjectAction(subjectId, action) {
  const subj = gameState.subjects.find(s => s.id === subjectId);
  if (!subj) return;
  const beforeBadgeIds = new Set(buildBadges(subj));

  const xpMap = { study: 10, revision: 15, mock: 50 };
  const compMap = { study: 2, revision: 3, mock: 5 };

  subj.xp = Math.min(MAX_XP_PER_SUBJECT, subj.xp + (xpMap[action] || 0));
  subj.completion = Math.min(100, subj.completion + (compMap[action] || 0));
  subj.sessions += action === 'study' ? 1 : 0;
  subj.revisions += action === 'revision' ? 1 : 0;
  subj.lastStudyDate = todayStr;
  const unlockedNow = buildBadges(subj).filter(id => !beforeBadgeIds.has(id));

  saveGameState();
  renderGameZone();
  unlockedNow.forEach((badgeId, idx) => {
    setTimeout(() => showBadgeToast(badgeId), idx * 320);
  });
}

function resetForm() {
  ['totalHours','dailyBefore','dailyAfter','examDate','articleshipEnd', 'subjects'].forEach(id => document.getElementById(id).value = '');
  document.getElementById('startDate').value = todayStr;
  document.getElementById('missedBefore').value = 0;
  document.getElementById('missedAfter').value = 0;
  document.getElementById('trackerOutput').innerHTML = '';
  const resultsEl = document.getElementById('results');
  resultsEl.style.display = 'none';
  resultsEl.classList.remove('results-pop');
  document.getElementById('gameZone').innerHTML = '';
  document.getElementById('gameStats').innerHTML = '';
  document.getElementById('globalBadges').innerHTML = '';
  document.getElementById('badgeCollectionSummary').textContent = 'Badge Collection';
  latestPlan = null;
  gameState = { subjects: [] };
  clearGameStateStorage();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function generatePlan() {
  const totalHours = parseFloat(document.getElementById('totalHours').value);
  const dailyBefore = parseFloat(document.getElementById('dailyBefore').value);
  const dailyAfter = parseFloat(document.getElementById('dailyAfter').value);
  const startDate  = new Date(document.getElementById('startDate').value);
  const articleshipEnd = new Date(document.getElementById('articleshipEnd').value);
  const examDate   = new Date(document.getElementById('examDate').value);

  if (!totalHours || !dailyBefore || !dailyAfter || !document.getElementById('startDate').value ||
      !document.getElementById('articleshipEnd').value || !document.getElementById('examDate').value) {
    alert('Please fill in all required fields.'); return;
  }
  if (isNaN(startDate) || isNaN(articleshipEnd) || isNaN(examDate)) { alert('Please enter valid dates.'); return; }
  if (startDate >= articleshipEnd || articleshipEnd >= examDate) {
    alert('Date order should be: Start Date < Articleship End Date < Exam Date.');
    return;
  }

  const beforeDays = diff(startDate, articleshipEnd);
  const afterDays = diff(articleshipEnd, examDate);
  const totalDays = beforeDays + afterDays;
  const totalAvailable = (beforeDays * dailyBefore) + (afterDays * dailyAfter);
  const canFinish = totalAvailable >= totalHours;
  const shortfall = Math.max(0, totalHours - totalAvailable);
  const beforeTargetHours = Math.min(totalHours * 0.4, beforeDays * dailyBefore);
  const afterTargetHours = Math.max(0, totalHours - beforeTargetHours);
  const neededBeforeDaily = beforeTargetHours / Math.max(beforeDays, 1);
  const neededAfterDaily = afterTargetHours / Math.max(afterDays, 1);

  const revisionDays = Math.max(7, Math.min(21, Math.floor(afterDays * 0.3)));
  const revisionHours = Math.ceil(totalHours * 0.25);
  const revisionPerDay = revisionHours / revisionDays;

  const intervals = [1, 3, 7, 14, 30];
  const ordinals  = ['1st','2nd','3rd','4th','5th'];
  const revSched  = intervals.map((iv, i) => {
    const revStart = shift(examDate, -revisionDays);
    const idealDate = shift(revStart, iv);
    const fits = idealDate <= examDate;
    const compIv = fits ? iv : Math.floor(iv * revisionDays / 30);
    return { name: ordinals[i] + ' Revision', idealDay: iv, idealDate, fits, compIv, compDate: shift(revStart, compIv) };
  });
  const possible = revSched.filter(r => r.fits).length;
  const score = Math.round((possible / 5) * 100);

  latestPlan = {
    totalHours, dailyBefore, dailyAfter, beforeDays, afterDays, totalDays,
    totalAvailable, examDate, startDate, articleshipEnd
  };

  // Initialize subject-wise game data and restore saved XP/badges for same subjects.
  const parsedSubjects = parseSubjectsInput();
  const savedState = loadGameState();
  const savedMap = new Map(
    savedState.subjects.map(s => [normalizeSubjectName(s.name), s])
  );
  const mergedSubjects = parsedSubjects.map(subj => {
    const saved = savedMap.get(normalizeSubjectName(subj.name));
    return saved ? { ...subj, ...saved, id: subj.id, name: subj.name } : subj;
  });
  gameState = { subjects: mergedSubjects };
  saveGameState();

  document.getElementById('results').style.display = 'block';
  document.getElementById('resultsTitle').textContent = 'CA Study Plan';

  document.getElementById('metricsGrid').innerHTML = [
    { label: 'Phase 1 Days',   value: beforeDays, sub: 'During articleship', cls: 'neutral' },
    { label: 'Phase 2 Days',   value: afterDays, sub: 'After articleship', cls: 'neutral' },
    { label: 'Given Split',    value: `${dailyBefore}/${dailyAfter}h`, sub: 'Before/After per day', cls: 'neutral' },
    { label: 'Revisions',      value: possible + '/5', sub: 'Possible cycles', cls: possible >= 4 ? 'good' : possible >= 2 ? 'warn' : 'bad' },
    { label: 'Capacity',       value: `${totalAvailable.toFixed(0)}h`, sub: `Need ${totalHours.toFixed(0)}h`, cls: canFinish ? 'good' : 'warn' },
    { label: 'Plan Score',     value: score + '%', sub: canFinish ? 'Feasible with your hours' : 'Tight with your hours', cls: score >= 70 ? 'good' : score >= 40 ? 'warn' : 'bad' },
  ].map(m => `<div class="metric ${m.cls}"><div class="metric-label">${m.label}</div><div class="metric-value">${m.value}</div><div class="metric-sub">${m.sub}</div></div>`).join('');

  const lp = Math.round((beforeDays / totalDays) * 100);
  document.getElementById('timelineTrack').innerHTML =
    `<div class="timeline-seg seg-learn" style="flex:${lp}">During Articleship</div>` +
    `<div class="timeline-seg seg-revise" style="flex:${100-lp}">After Articleship</div>`;
  document.getElementById('timelineLabels').innerHTML =
    `<span>${fmt(startDate)}</span><span>${fmt(articleshipEnd)}</span><span>${fmt(examDate)}</span>`;

  const ins = [];
  ins.push(canFinish
    ? { t:'ok', ic:'✓', tx:`Feasible with your given hours: <strong>${dailyBefore}h</strong> during articleship and <strong>${dailyAfter}h</strong> after articleship.` }
    : { t:'err', ic:'✗', tx:`With your fixed hours, plan is short by <strong>${shortfall.toFixed(1)}h</strong>. Keep same daily hours and compensate using extra weekend blocks/missed-day recovery.` });
  ins.push({ t:'info', ic:'⏱', tx:`Phase-wise load target: ~<strong>${neededBeforeDaily.toFixed(1)}h/day</strong> before and <strong>${neededAfterDaily.toFixed(1)}h/day</strong> after articleship (within your limits).` });
  ins.push(possible >= 4
    ? { t:'ok', ic:'✓', tx:`<strong>${possible}/5 revision cycles</strong> fit - excellent long-term retention expected.` }
    : possible >= 2
    ? { t:'warn', ic:'⚠', tx:`Only <strong>${possible}/5 revisions</strong> possible. Keep revision window protected at <strong>${revisionDays} days</strong>.` }
    : { t:'err', ic:'✗', tx:`<strong>Critical:</strong> Only ${possible} revision fits. High forgetting risk. Move target much earlier.` });
  ins.push(revisionDays < 10
    ? { t:'err', ic:'✗', tx:`Revision window of <strong>${revisionDays} days</strong> is dangerously short. Aim for 20-30 days.` }
    : revisionDays < 20
    ? { t:'warn', ic:'⚠', tx:`Revision window: ${revisionDays} days - tight. Aim for 25+ days if possible.` }
    : { t:'ok', ic:'✓', tx:`Revision window of <strong>${revisionDays} days</strong> is healthy for spaced repetition.` });
  const phase1Revision = dailyBefore >= 4
    ? 'Phase 1 revision can be done daily: 60 min previous topic + 30 min formula recall.'
    : 'Phase 1 revision should be on a 2-day cycle: Day 1 learn, Day 2 45-60 min revision of Day 1 + 15 min recall.';
  ins.push({ t:'info', ic:'ℹ', tx: phase1Revision });

  document.getElementById('insightsList').innerHTML = ins.map(i =>
    `<div class="insight ${i.t}"><div class="insight-icon">${i.ic}</div><div>${i.tx}</div></div>`).join('');

  document.getElementById('revisionCards').innerHTML = revSched.map(r => {
    const sc = r.fits ? 'rev-ok' : (r.compIv > 0 ? 'rev-warn' : 'rev-bad');
    const st = r.fits ? 'Fits ✓' : (r.compIv > 0 ? 'Compressed' : 'Not possible');
    const dd = r.fits ? fmt(r.idealDate) : (r.compIv > 0 ? fmt(r.compDate) : '-');
    const iv = r.fits ? `+${r.idealDay} days` : (r.compIv > 0 ? `+${r.compIv}d (was +${r.idealDay})` : `+${r.idealDay}d ideal`);
    return `<div class="rev-card">
      <div class="rev-card-left">
        <div class="rev-card-name">${r.name}</div>
        <div class="rev-card-date">${dd}</div>
      </div>
      <div class="rev-card-right">
        <div class="rev-card-interval">${iv}</div>
        <span class="rev-badge ${sc}">${st}</span>
      </div>
    </div>`;
  }).join('');

  const f = n => (Math.round(n * 10) / 10).toFixed(1);
  document.getElementById('dailyPlan').innerHTML = `
    <div class="daily-block">
      <div class="daily-phase">During Articleship (Before ${fmt(articleshipEnd)})</div>
      <div class="daily-items">
        <div class="daily-item di-learn">📚 ${f(dailyBefore * 0.65)}h Concepts + lectures</div>
        <div class="daily-item di-test">🧩 ${f(dailyBefore * 0.2)}h MCQ / practical questions</div>
        <div class="daily-item di-revise">🔁 ${f(dailyBefore * 0.15)}h quick recall</div>
        <div class="daily-item di-revise">📌 ${dailyBefore >= 4 ? '1-day cycle revision' : '2-day cycle revision'}</div>
      </div>
    </div>
    <div class="daily-block">
      <div class="daily-phase">After Articleship (After ${fmt(articleshipEnd)})</div>
      <div class="daily-items">
        <div class="daily-item di-learn">📚 ${f(dailyAfter * 0.45)}h backlog + depth study</div>
        <div class="daily-item di-test">📝 ${f(dailyAfter * 0.35)}h tests + PYQs</div>
        <div class="daily-item di-revise">🔁 ${f(dailyAfter * 0.2)}h revision + mistakes book</div>
      </div>
    </div>
    <div class="daily-block">
      <div class="daily-phase">Revision-Only Days (Last ${revisionDays} Days)</div>
      <div class="daily-items">
        <div class="daily-item di-revise">🔁 ${f(revisionPerDay)}h revision chunks/day</div>
        <div class="daily-item di-test">📝 1 timed set + 1 analysis block</div>
        <div class="daily-item di-learn">🎯 Cover 2 heavy + 1 light topic/day</div>
      </div>
    </div>`;

  const rec = [];
  if (!canFinish) rec.push({ t:'warn', ic:'📅', tx:`Do not increase daily hours unrealistically. Recover gap via weekly buffer sessions (e.g., 2 extra weekend blocks).` });
  rec.push({ t:'info', ic:'🧭', tx:`During articleship, protect minimum <strong>${dailyBefore}h/day</strong> with fixed slots (morning/evening).` });
  rec.push({ t:'info', ic:'📘', tx:`After articleship, shift to test-first revision: solve then read theory for mistakes.` });
  rec.push({ t:'info', ic:'🧠', tx:`Use active recall - test yourself after each topic, do not just re-read.` });
  rec.push({ t:'info', ic:'📊', tx:`Track missed days weekly and use the re-adjust box to avoid deadline shock.` });
  if (possible >= 4) rec.push({ t:'ok', ic:'🎯', tx:`Plan is strong. Stick to the phase split and keep mocks in final revision window.` });

  document.getElementById('recoList').innerHTML = rec.map(r =>
    `<div class="insight ${r.t}"><div class="insight-icon">${r.ic}</div><div>${r.tx}</div></div>`).join('');

  renderGameZone();
  playResultsPopAnimation();
  setTimeout(() => document.getElementById('results').scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
}

function reAdjustPlan() {
  if (!latestPlan) {
    alert('Generate a plan first.');
    return;
  }
  const missedBefore = Math.max(0, parseInt(document.getElementById('missedBefore').value || '0', 10));
  const missedAfter = Math.max(0, parseInt(document.getElementById('missedAfter').value || '0', 10));
  const safeMissedBefore = Math.min(missedBefore, latestPlan.beforeDays);
  const safeMissedAfter = Math.min(missedAfter, latestPlan.afterDays);

  const remBeforeDays = Math.max(0, latestPlan.beforeDays - safeMissedBefore);
  const remAfterDays = Math.max(1, latestPlan.afterDays - safeMissedAfter);
  const remTotalDays = remBeforeDays + remAfterDays;

  const baselineDaily = latestPlan.totalHours / Math.max(remTotalDays, 1);

  const beforePossible = remBeforeDays * latestPlan.dailyBefore;
  const afterNeedForCompletion = Math.max(0, latestPlan.totalHours - beforePossible);
  const afterDailyNeeded = afterNeedForCompletion / remAfterDays;
  const afterShort = Math.max(0, afterNeedForCompletion - (remAfterDays * latestPlan.dailyAfter));
  const extraSessionsNeeded = Math.ceil(afterShort / Math.max(latestPlan.dailyAfter, 1));

  document.getElementById('trackerOutput').innerHTML = `
    <div class="insight info">
      <div class="insight-icon">📌</div>
      <div>Remaining days: <strong>${remBeforeDays}</strong> (before) and <strong>${remAfterDays}</strong> (after). Baseline from now: <strong>${baselineDaily.toFixed(1)}h/day</strong>.</div>
    </div>
    <div class="insight warn">
      <div class="insight-icon">⚡</div>
      <div>Required after-articleship effort becomes <strong>${afterDailyNeeded.toFixed(1)}h/day</strong> (your limit: ${latestPlan.dailyAfter}h/day).</div>
    </div>
    <div class="insight ok">
      <div class="insight-icon">✅</div>
      <div>${afterShort > 0 ? `Still short by <strong>${afterShort.toFixed(1)}h</strong>. Add about <strong>${extraSessionsNeeded}</strong> extra full sessions (weekends/holidays).` : 'Current hours are enough after adjustment. Keep weekly buffer test + revision slot.'}</div>
    </div>`;
}

(function hydrateSubjectsInputFromStorage() {
  const savedSubjects = localStorage.getItem(SUBJECTS_KEY);
  if (savedSubjects) {
    document.getElementById('subjects').value = savedSubjects;
  }
})();
