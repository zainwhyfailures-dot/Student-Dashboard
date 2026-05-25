/* ══════════════════════════════════════════════════
   StudyOS — Complete JavaScript
══════════════════════════════════════════════════ */
'use strict';

// ── STATE ────────────────────────────────────────
let state = {
  tasks: [],
  assignments: [],
  notifications: [],
  profile: { name: '', grade: '', school: '', goal: '' },
  pomodoroSessions: 0,
  theme: 'dark'
};

let timerInterval = null;
let timerSeconds = 25 * 60;
let timerTotal = 25 * 60;
let timerRunning = false;
let timerMode = 'pomodoro';
let currentWeekOffset = 0;
let progressChart = null;
let currentFilter = 'all';

const MODES = {
  pomodoro: { label: 'Focus Time',   mins: 25, color: '#7c6af7' },
  short:    { label: 'Short Break',  mins: 5,  color: '#34d399' },
  long:     { label: 'Long Break',   mins: 15, color: '#60a5fa' },
  custom:   { label: 'Custom Timer', mins: 45, color: '#fbbf24' }
};

const QUOTES = [
  { text: "The secret of getting ahead is getting started.", author: "Mark Twain" },
  { text: "It always seems impossible until it's done.", author: "Nelson Mandela" },
  { text: "Don't watch the clock; do what it does. Keep going.", author: "Sam Levenson" },
  { text: "The expert in anything was once a beginner.", author: "Helen Hayes" },
  { text: "Success is the sum of small efforts, repeated day in and day out.", author: "Robert Collier" },
  { text: "Believe you can and you're halfway there.", author: "Theodore Roosevelt" },
  { text: "Study hard what interests you the most in the most undisciplined way.", author: "Richard Feynman" },
  { text: "Education is not the filling of a pail, but the lighting of a fire.", author: "W.B. Yeats" },
  { text: "The more that you read, the more things you will know.", author: "Dr. Seuss" },
  { text: "An investment in knowledge pays the best interest.", author: "Benjamin Franklin" }
];

// ── STORAGE ──────────────────────────────────────
function save() {
  try { localStorage.setItem('studyos', JSON.stringify(state)); } catch(e) {}
}
function load() {
  try {
    const d = localStorage.getItem('studyos');
    if (d) state = { ...state, ...JSON.parse(d) };
  } catch(e) {}
}

// ── UTILS ────────────────────────────────────────
function genId() { return Date.now().toString(36) + Math.random().toString(36).slice(2); }

function formatDate(dateStr) {
  if (!dateStr) return 'No deadline';
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function daysUntil(dateStr) {
  if (!dateStr) return Infinity;
  const today = new Date(); today.setHours(0,0,0,0);
  const due   = new Date(dateStr + 'T00:00:00');
  return Math.floor((due - today) / 86400000);
}

function toast(msg, type = 'info') {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = `toast ${type} show`;
  clearTimeout(t._to);
  t._to = setTimeout(() => t.classList.remove('show'), 3000);
}

function showSection(id) {
  document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(b => b.classList.remove('active'));
  document.getElementById('sec-' + id)?.classList.add('active');
  document.querySelector(`[data-section="${id}"]`)?.classList.add('active');

  if (id === 'dashboard') renderDashboard();
  if (id === 'tasks')    renderTasks();
  if (id === 'assignments') renderAssignments();
  if (id === 'calendar') renderCalendar();
  if (id === 'notifications') renderNotifications();
  if (id === 'profile')  renderProfile();
}

// ── THEME ────────────────────────────────────────
function applyTheme(t) {
  state.theme = t;
  document.documentElement.setAttribute('data-theme', t);
  const icon = t === 'dark' ? '☀' : '☾';
  document.getElementById('themeIcon').textContent = icon;
  document.getElementById('themeIconMobile').textContent = icon;
  save();
}
function toggleTheme() { applyTheme(state.theme === 'dark' ? 'light' : 'dark'); }

// ── DASHBOARD ────────────────────────────────────
function renderDashboard() {
  const today = new Date(); today.setHours(0,0,0,0);
  const todayStr = today.toISOString().slice(0,10);

  const total   = state.tasks.length;
  const done    = state.tasks.filter(t => t.completed).length;
  const pending = total - done;
  const dueToday = [...state.tasks, ...state.assignments].filter(i => i.deadline === todayStr || i.due === todayStr).length;

  document.getElementById('statTotal').textContent   = total;
  document.getElementById('statPending').textContent = pending;
  document.getElementById('statDone').textContent    = done;
  document.getElementById('statDue').textContent     = dueToday;

  // Today date
  document.getElementById('todayDate').textContent =
    new Date().toLocaleDateString('en-US', { weekday:'long', year:'numeric', month:'long', day:'numeric' });

  // Upcoming deadlines
  const items = [
    ...state.tasks.filter(t => !t.completed && t.deadline).map(t => ({ title: t.title, date: t.deadline, type: 'task' })),
    ...state.assignments.map(a => ({ title: a.title, date: a.due, type: 'assign' }))
  ].filter(i => i.date)
   .sort((a,b) => a.date.localeCompare(b.date))
   .slice(0, 6);

  const ul = document.getElementById('upcomingList');
  if (!items.length) { ul.innerHTML = '<p class="empty-state">No upcoming deadlines 🎉</p>'; }
  else {
    ul.innerHTML = items.map(i => {
      const d = daysUntil(i.date);
      const cls = d < 0 ? 'urgent' : d <= 2 ? 'urgent' : d <= 5 ? 'soon' : '';
      const label = d < 0 ? 'Overdue' : d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : `${d} days`;
      return `<div class="deadline-item ${cls}">
        <div class="deadline-info">
          <div class="deadline-title">${esc(i.title)}</div>
          <div class="deadline-date">${formatDate(i.date)} · ${label}</div>
        </div>
        <span class="deadline-tag ${i.type === 'task' ? 'tag-task' : 'tag-assign'}">${i.type}</span>
      </div>`;
    }).join('');
  }

  // Chart
  renderChart(done, pending);

  // Quote
  randomQuote();

  // Notifications
  generateNotifications();
}

function renderChart(done, pending) {
  const ctx = document.getElementById('progressChart');
  if (!ctx) return;
  if (progressChart) { progressChart.destroy(); progressChart = null; }

  const isDark = state.theme === 'dark';
  progressChart = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: ['Completed', 'Pending'],
      datasets: [{
        data: [done || 0, pending || 0],
        backgroundColor: ['#34d399', '#7c6af7'],
        borderColor: isDark ? '#15171f' : '#ffffff',
        borderWidth: 4,
        hoverOffset: 8
      }]
    },
    options: {
      responsive: true,
      cutout: '70%',
      plugins: {
        legend: {
          position: 'bottom',
          labels: { color: isDark ? '#8b90a8' : '#555875', font: { family: 'DM Sans', size: 12 }, padding: 16 }
        },
        tooltip: {
          callbacks: { label: ctx => ` ${ctx.label}: ${ctx.raw}` }
        }
      }
    }
  });
}

// ── QUOTES ───────────────────────────────────────
let lastQuoteIdx = -1;
function randomQuote() {
  let idx;
  do { idx = Math.floor(Math.random() * QUOTES.length); } while(idx === lastQuoteIdx);
  lastQuoteIdx = idx;
  const q = QUOTES[idx];
  document.getElementById('quoteText').textContent   = q.text;
  document.getElementById('quoteAuthor').textContent = '— ' + q.author;
}

// ── TASKS ────────────────────────────────────────
function renderTasks() {
  const list = document.getElementById('taskList');
  let tasks = [...state.tasks];

  if (currentFilter === 'pending')   tasks = tasks.filter(t => !t.completed);
  if (currentFilter === 'completed') tasks = tasks.filter(t =>  t.completed);
  if (['high','medium','low'].includes(currentFilter)) tasks = tasks.filter(t => t.priority === currentFilter);

  // Sort: pending first, then by deadline
  tasks.sort((a,b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    if (a.deadline && b.deadline) return a.deadline.localeCompare(b.deadline);
    return 0;
  });

  if (!tasks.length) { list.innerHTML = '<p class="empty-state">No tasks here yet!</p>'; return; }

  list.innerHTML = tasks.map(t => {
    const dStr = t.deadline ? (() => {
      const d = daysUntil(t.deadline);
      const base = formatDate(t.deadline);
      const hint = d < 0 ? ' · ⚠ Overdue' : d === 0 ? ' · Today!' : '';
      return `<span class="task-date">${base}${hint}</span>`;
    })() : '';

    return `<div class="task-item ${t.completed ? 'completed' : ''}" data-id="${t.id}">
      <div class="task-check ${t.completed ? 'checked' : ''}" data-tid="${t.id}" title="Toggle complete"></div>
      <div class="task-body">
        <div class="task-title">${esc(t.title)}</div>
        ${t.desc ? `<div class="task-desc">${esc(t.desc)}</div>` : ''}
        <div class="task-meta">
          <span class="priority-badge priority-${t.priority}">${t.priority}</span>
          ${dStr}
          ${t.subject ? `<span class="task-subject">${esc(t.subject)}</span>` : ''}
        </div>
      </div>
      <div class="task-actions">
        <button class="icon-btn" data-edit="${t.id}" title="Edit">✎</button>
        <button class="icon-btn delete" data-del="${t.id}" title="Delete">✕</button>
      </div>
    </div>`;
  }).join('');

  // Events
  list.querySelectorAll('.task-check').forEach(el => {
    el.addEventListener('click', () => toggleTask(el.dataset.tid));
  });
  list.querySelectorAll('[data-edit]').forEach(el => {
    el.addEventListener('click', () => openEditTask(el.dataset.edit));
  });
  list.querySelectorAll('[data-del]').forEach(el => {
    el.addEventListener('click', () => deleteTask(el.dataset.del));
  });
}

function toggleTask(id) {
  const t = state.tasks.find(t => t.id === id);
  if (t) { t.completed = !t.completed; save(); renderTasks(); updateStats(); }
}

function deleteTask(id) {
  state.tasks = state.tasks.filter(t => t.id !== id);
  save(); renderTasks(); updateStats(); toast('Task deleted', 'info');
}

function openTaskModal(editId = null) {
  const ov = document.getElementById('taskModalOverlay');
  document.getElementById('taskModalTitle').textContent = editId ? 'Edit Task' : 'New Task';
  document.getElementById('taskEditId').value = editId || '';

  if (editId) {
    const t = state.tasks.find(t => t.id === editId);
    if (t) {
      document.getElementById('taskTitle').value    = t.title;
      document.getElementById('taskDesc').value     = t.desc || '';
      document.getElementById('taskDeadline').value = t.deadline || '';
      document.getElementById('taskPriority').value = t.priority;
      document.getElementById('taskSubject').value  = t.subject || '';
    }
  } else {
    document.getElementById('taskTitle').value    = '';
    document.getElementById('taskDesc').value     = '';
    document.getElementById('taskDeadline').value = '';
    document.getElementById('taskPriority').value = 'medium';
    document.getElementById('taskSubject').value  = '';
  }
  ov.classList.add('open');
}

function openEditTask(id) { openTaskModal(id); }

function saveTask() {
  const title = document.getElementById('taskTitle').value.trim();
  if (!title) { toast('Please enter a task title', 'error'); return; }

  const id = document.getElementById('taskEditId').value;
  const data = {
    title,
    desc:     document.getElementById('taskDesc').value.trim(),
    deadline: document.getElementById('taskDeadline').value,
    priority: document.getElementById('taskPriority').value,
    subject:  document.getElementById('taskSubject').value.trim()
  };

  if (id) {
    const idx = state.tasks.findIndex(t => t.id === id);
    if (idx >= 0) state.tasks[idx] = { ...state.tasks[idx], ...data };
    toast('Task updated', 'success');
  } else {
    state.tasks.unshift({ id: genId(), completed: false, createdAt: Date.now(), ...data });
    toast('Task added!', 'success');
    addNotification('📋 New Task', `"${title}" was added`, 'task');
  }

  save();
  document.getElementById('taskModalOverlay').classList.remove('open');
  renderTasks(); updateStats();
}

// ── ASSIGNMENTS ───────────────────────────────────
function renderAssignments() {
  const grid = document.getElementById('assignmentGrid');
  if (!state.assignments.length) {
    grid.innerHTML = '<p class="empty-state">No assignments yet. Add one!</p>'; return;
  }

  const today = new Date().toISOString().slice(0,10);
  grid.innerHTML = state.assignments
    .sort((a,b) => (a.due || '').localeCompare(b.due || ''))
    .map(a => {
    const d = daysUntil(a.due);
    const overdue = a.due && a.due < today;
    const dueLabel = !a.due ? 'No due date' : overdue ? `Overdue (${formatDate(a.due)})` : `Due: ${formatDate(a.due)}`;

    return `<div class="assign-card" data-id="${a.id}">
      <div class="assign-top">
        <div>
          <div class="assign-title">${esc(a.title)}</div>
          ${a.subject ? `<div class="assign-subject">${esc(a.subject)}</div>` : ''}
        </div>
        <div class="assign-actions">
          <button class="icon-btn" data-aedit="${a.id}">✎</button>
          <button class="icon-btn delete" data-adel="${a.id}">✕</button>
        </div>
      </div>
      <div class="assign-meta">
        <span class="assign-due ${overdue ? 'overdue' : ''}">${dueLabel}</span>
      </div>
      <div>
        <div class="progress-bar-wrap">
          <div class="progress-label"><span>Progress</span><span>${a.progress || 0}%</span></div>
          <div class="progress-track"><div class="progress-fill" style="width:${a.progress || 0}%"></div></div>
        </div>
      </div>
      ${a.notes ? `<div class="assign-notes">${esc(a.notes)}</div>` : ''}
      ${a.fileName ? `<span class="assign-file">📎 ${esc(a.fileName)}</span>` : ''}
    </div>`;
  }).join('');

  grid.querySelectorAll('[data-aedit]').forEach(el =>
    el.addEventListener('click', () => openEditAssign(el.dataset.aedit)));
  grid.querySelectorAll('[data-adel]').forEach(el =>
    el.addEventListener('click', () => deleteAssign(el.dataset.adel)));
}

function deleteAssign(id) {
  state.assignments = state.assignments.filter(a => a.id !== id);
  save(); renderAssignments(); updateStats(); toast('Assignment deleted', 'info');
}

function openAssignModal(editId = null) {
  document.getElementById('assignModalTitle').textContent = editId ? 'Edit Assignment' : 'New Assignment';
  document.getElementById('assignEditId').value = editId || '';

  if (editId) {
    const a = state.assignments.find(a => a.id === editId);
    if (a) {
      document.getElementById('assignTitle').value    = a.title;
      document.getElementById('assignSubject').value  = a.subject || '';
      document.getElementById('assignDue').value      = a.due || '';
      document.getElementById('assignProgress').value = a.progress || 0;
      document.getElementById('assignNotes').value    = a.notes || '';
      document.getElementById('fileName').textContent = a.fileName ? '📎 ' + a.fileName : '';
    }
  } else {
    document.getElementById('assignTitle').value    = '';
    document.getElementById('assignSubject').value  = '';
    document.getElementById('assignDue').value      = '';
    document.getElementById('assignProgress').value = 0;
    document.getElementById('assignNotes').value    = '';
    document.getElementById('fileName').textContent = '';
  }
  document.getElementById('assignModalOverlay').classList.add('open');
}

function openEditAssign(id) { openAssignModal(id); }

function saveAssign() {
  const title = document.getElementById('assignTitle').value.trim();
  if (!title) { toast('Please enter a title', 'error'); return; }

  const id = document.getElementById('assignEditId').value;
  const prog = parseInt(document.getElementById('assignProgress').value) || 0;
  const data = {
    title,
    subject:  document.getElementById('assignSubject').value.trim(),
    due:      document.getElementById('assignDue').value,
    progress: Math.min(100, Math.max(0, prog)),
    notes:    document.getElementById('assignNotes').value.trim(),
    fileName: document.getElementById('fileName').textContent.replace('📎 ', '') || ''
  };

  if (id) {
    const idx = state.assignments.findIndex(a => a.id === id);
    if (idx >= 0) state.assignments[idx] = { ...state.assignments[idx], ...data };
    toast('Assignment updated', 'success');
  } else {
    state.assignments.unshift({ id: genId(), createdAt: Date.now(), ...data });
    toast('Assignment added!', 'success');
    addNotification('📚 New Assignment', `"${title}" due ${formatDate(data.due)}`, 'assign');
  }

  save();
  document.getElementById('assignModalOverlay').classList.remove('open');
  renderAssignments(); updateStats();
}

// ── TIMER ─────────────────────────────────────────
function setTimerMode(mode) {
  timerMode = mode;
  const m = MODES[mode];
  timerSeconds = m.mins * 60;
  timerTotal   = m.mins * 60;
  stopTimer();
  updateTimerDisplay();
  updateRing();
  document.getElementById('timerLabel').textContent = m.label;
  document.getElementById('customTimeWrap').style.display = mode === 'custom' ? 'flex' : 'none';
  document.querySelector('.ring-fill').style.stroke = m.color;
}

function updateTimerDisplay() {
  const m = Math.floor(timerSeconds / 60);
  const s = timerSeconds % 60;
  document.getElementById('timerMins').textContent = String(m).padStart(2,'0');
  document.getElementById('timerSecs').textContent = String(s).padStart(2,'0');
}

function updateRing() {
  const circ = 2 * Math.PI * 85;
  const offset = circ * (1 - timerSeconds / timerTotal);
  document.getElementById('ringFill').style.strokeDashoffset = circ - offset;
}

function startTimer() {
  if (timerRunning) { pauseTimer(); return; }
  timerRunning = true;
  document.getElementById('timerStart').textContent = '⏸ Pause';
  timerInterval = setInterval(() => {
    if (timerSeconds <= 0) {
      clearInterval(timerInterval);
      timerRunning = false;
      document.getElementById('timerStart').textContent = '▶ Start';
      onTimerEnd();
      return;
    }
    timerSeconds--;
    updateTimerDisplay();
    updateRing();
  }, 1000);
}

function pauseTimer() {
  clearInterval(timerInterval);
  timerRunning = false;
  document.getElementById('timerStart').textContent = '▶ Resume';
}

function stopTimer() {
  clearInterval(timerInterval);
  timerRunning = false;
  document.getElementById('timerStart').textContent = '▶ Start';
}

function resetTimer() {
  stopTimer();
  setTimerMode(timerMode);
}

function skipTimer() {
  stopTimer();
  const next = timerMode === 'pomodoro' ? 'short' : 'pomodoro';
  document.querySelectorAll('.mode-tab').forEach(b => {
    b.classList.toggle('active', b.dataset.mode === next);
  });
  setTimerMode(next);
}

function onTimerEnd() {
  if (timerMode === 'pomodoro') {
    state.pomodoroSessions++;
    save();
    document.getElementById('pomodoroCount').textContent = state.pomodoroSessions;
    toast('🎉 Focus session complete! Take a break.', 'success');
    addNotification('⏰ Session Complete', 'Great work! Time for a break.', 'timer');
    generateNotifications();
  } else {
    toast('Break over! Time to focus.', 'info');
  }
}

// ── CALENDAR ──────────────────────────────────────
function renderCalendar() {
  const grid = document.getElementById('calendarGrid');
  const today = new Date(); today.setHours(0,0,0,0);
  const startOfWeek = new Date(today);
  startOfWeek.setDate(today.getDate() - today.getDay() + currentWeekOffset * 7);

  const days = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  const weekDates = days.map((_,i) => {
    const d = new Date(startOfWeek); d.setDate(startOfWeek.getDate() + i); return d;
  });

  const rangeStart = weekDates[0].toLocaleDateString('en-US',{month:'short',day:'numeric'});
  const rangeEnd   = weekDates[6].toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'});
  document.getElementById('weekRange').textContent = `${rangeStart} – ${rangeEnd}`;

  grid.innerHTML =
    days.map(d => `<div class="cal-day-header">${d}</div>`).join('') +
    weekDates.map(date => {
      const ds = date.toISOString().slice(0,10);
      const isToday = date.getTime() === today.getTime();

      const taskEvents = state.tasks
        .filter(t => t.deadline === ds && !t.completed)
        .map(t => `<div class="cal-event cal-task" title="${esc(t.title)}">${esc(t.title)}</div>`);

      const assignEvents = state.assignments
        .filter(a => a.due === ds)
        .map(a => `<div class="cal-event cal-assign" title="${esc(a.title)}">${esc(a.title)}</div>`);

      return `<div class="cal-day ${isToday ? 'today' : ''}">
        <div class="cal-date">${date.getDate()}</div>
        ${taskEvents.join('')}
        ${assignEvents.join('')}
      </div>`;
    }).join('');
}

// ── NOTIFICATIONS ─────────────────────────────────
function addNotification(title, msg, type = 'info') {
  state.notifications.unshift({
    id: genId(), title, msg, type, time: Date.now(), unread: true
  });
  if (state.notifications.length > 50) state.notifications.pop();
  save();
  updateNotifBadge();
}

function generateNotifications() {
  const today = new Date().toISOString().slice(0,10);
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0,10);

  // Check deadlines once per session
  state.tasks.filter(t => !t.completed && (t.deadline === today || t.deadline === tomorrow))
    .forEach(t => {
      const existing = state.notifications.find(n => n.title.includes(t.title.slice(0,15)));
      if (!existing) {
        const when = t.deadline === today ? 'today' : 'tomorrow';
        addNotification('⚠ Task Due', `"${t.title}" is due ${when}`, 'urgent');
      }
    });

  state.assignments.filter(a => a.due === today || a.due === tomorrow)
    .forEach(a => {
      const existing = state.notifications.find(n => n.title.includes(a.title.slice(0,15)));
      if (!existing) {
        const when = a.due === today ? 'today' : 'tomorrow';
        addNotification('📚 Assignment Due', `"${a.title}" is due ${when}`, 'urgent');
      }
    });

  updateNotifBadge();
}

function updateNotifBadge() {
  const count = state.notifications.filter(n => n.unread).length;
  const badge = document.getElementById('notif-badge');
  badge.textContent = count;
  badge.classList.toggle('show', count > 0);
  document.getElementById('notif-badge').textContent = count;
}

function renderNotifications() {
  const list = document.getElementById('notifList');
  state.notifications.forEach(n => n.unread = false);
  save(); updateNotifBadge();

  if (!state.notifications.length) {
    list.innerHTML = '<p class="empty-state">All caught up! No notifications.</p>'; return;
  }

  const icons = { task:'📋', assign:'📚', timer:'⏰', urgent:'⚠', info:'◉' };
  list.innerHTML = state.notifications.map(n => {
    const ago = timeAgo(n.time);
    return `<div class="notif-item ${n.unread ? 'unread' : ''}">
      <div class="notif-icon">${icons[n.type] || '◉'}</div>
      <div class="notif-body">
        <div class="notif-title">${esc(n.title)}</div>
        <div class="notif-msg">${esc(n.msg)}</div>
        <div class="notif-time">${ago}</div>
      </div>
    </div>`;
  }).join('');
}

function timeAgo(ts) {
  const d = Date.now() - ts;
  if (d < 60000)  return 'Just now';
  if (d < 3600000) return `${Math.floor(d/60000)}m ago`;
  if (d < 86400000) return `${Math.floor(d/3600000)}h ago`;
  return `${Math.floor(d/86400000)}d ago`;
}

// ── PROFILE ───────────────────────────────────────
function renderProfile() {
  const p = state.profile;
  document.getElementById('profileName').value   = p.name || '';
  document.getElementById('profileGrade').value  = p.grade || '';
  document.getElementById('profileSchool').value = p.school || '';
  document.getElementById('profileGoal').value   = p.goal || '';

  const letter = (p.name || 'S').charAt(0).toUpperCase();
  document.getElementById('avatarBig').textContent   = letter;
  document.getElementById('sidebarAvatar').textContent = letter;
  document.getElementById('greetName').textContent   = p.name || 'Student';

  const total = state.tasks.length;
  const done  = state.tasks.filter(t => t.completed).length;
  const rate  = total ? Math.round(done/total*100) : 0;

  document.getElementById('pstatTotal').textContent    = total;
  document.getElementById('pstatDone').textContent     = done;
  document.getElementById('pstatAssign').textContent   = state.assignments.length;
  document.getElementById('pstatSessions').textContent = state.pomodoroSessions;
  document.getElementById('pstatRate').textContent     = rate + '%';
  document.getElementById('overallProgress').style.width = rate + '%';
}

function saveProfile() {
  state.profile = {
    name:   document.getElementById('profileName').value.trim(),
    grade:  document.getElementById('profileGrade').value.trim(),
    school: document.getElementById('profileSchool').value.trim(),
    goal:   document.getElementById('profileGoal').value.trim()
  };
  save(); renderProfile(); toast('Profile saved!', 'success');
}

function updateStats() {
  const total = state.tasks.length;
  const done  = state.tasks.filter(t => t.completed).length;
  document.getElementById('statTotal').textContent   = total;
  document.getElementById('statPending').textContent = total - done;
  document.getElementById('statDone').textContent    = done;
}

// ── ESCAPE ────────────────────────────────────────
function esc(str) {
  if (!str) return '';
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// ── INIT ──────────────────────────────────────────
function init() {
  load();
  applyTheme(state.theme);
  document.getElementById('pomodoroCount').textContent = state.pomodoroSessions;

  // Sidebar nav
  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.addEventListener('click', () => {
      const s = btn.dataset.section;
      showSection(s);
      // Close mobile sidebar
      document.getElementById('sidebar').classList.remove('open');
      document.getElementById('sidebarOverlay').classList.remove('open');
    });
  });

  // Theme toggles
  document.getElementById('themeToggle').addEventListener('click', toggleTheme);
  document.getElementById('themeToggleMobile').addEventListener('click', toggleTheme);

  // Mobile sidebar
  document.getElementById('hamburger').addEventListener('click', () => {
    document.getElementById('sidebar').classList.toggle('open');
    document.getElementById('sidebarOverlay').classList.toggle('open');
  });
  document.getElementById('sidebarOverlay').addEventListener('click', () => {
    document.getElementById('sidebar').classList.remove('open');
    document.getElementById('sidebarOverlay').classList.remove('open');
  });

  // Task modal
  document.getElementById('openTaskModal').addEventListener('click', () => openTaskModal());
  document.getElementById('closeTaskModal').addEventListener('click', () =>
    document.getElementById('taskModalOverlay').classList.remove('open'));
  document.getElementById('cancelTask').addEventListener('click', () =>
    document.getElementById('taskModalOverlay').classList.remove('open'));
  document.getElementById('saveTask').addEventListener('click', saveTask);
  document.getElementById('taskModalOverlay').addEventListener('click', e => {
    if (e.target.id === 'taskModalOverlay') e.target.classList.remove('open');
  });

  // Assignment modal
  document.getElementById('openAssignModal').addEventListener('click', () => openAssignModal());
  document.getElementById('closeAssignModal').addEventListener('click', () =>
    document.getElementById('assignModalOverlay').classList.remove('open'));
  document.getElementById('cancelAssign').addEventListener('click', () =>
    document.getElementById('assignModalOverlay').classList.remove('open'));
  document.getElementById('saveAssign').addEventListener('click', saveAssign);
  document.getElementById('assignModalOverlay').addEventListener('click', e => {
    if (e.target.id === 'assignModalOverlay') e.target.classList.remove('open');
  });

  // File upload zone
  const fileZone = document.getElementById('fileZone');
  const fileInput = document.getElementById('assignFile');
  fileZone.addEventListener('click', () => fileInput.click());
  fileZone.addEventListener('dragover', e => { e.preventDefault(); fileZone.style.borderColor = 'var(--accent)'; });
  fileZone.addEventListener('dragleave', () => fileZone.style.borderColor = '');
  fileZone.addEventListener('drop', e => {
    e.preventDefault(); fileZone.style.borderColor = '';
    const f = e.dataTransfer.files[0];
    if (f) document.getElementById('fileName').textContent = '📎 ' + f.name;
  });
  fileInput.addEventListener('change', () => {
    if (fileInput.files[0]) document.getElementById('fileName').textContent = '📎 ' + fileInput.files[0].name;
  });

  // Task filters
  document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentFilter = btn.dataset.filter;
      renderTasks();
    });
  });

  // Timer
  document.getElementById('timerStart').addEventListener('click', startTimer);
  document.getElementById('timerReset').addEventListener('click', resetTimer);
  document.getElementById('timerSkip').addEventListener('click',  skipTimer);

  document.querySelectorAll('.mode-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.mode-tab').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      setTimerMode(btn.dataset.mode);
    });
  });

  document.getElementById('applyCustom').addEventListener('click', () => {
    const m = parseInt(document.getElementById('customMins').value) || 25;
    MODES.custom.mins = m;
    setTimerMode('custom');
  });

  // Calendar nav
  document.getElementById('prevWeek').addEventListener('click', () => { currentWeekOffset--; renderCalendar(); });
  document.getElementById('nextWeek').addEventListener('click', () => { currentWeekOffset++; renderCalendar(); });

  // Notifications
  document.getElementById('clearNotifs').addEventListener('click', () => {
    state.notifications = []; save(); updateNotifBadge(); renderNotifications();
  });

  // Profile
  document.getElementById('saveProfile').addEventListener('click', saveProfile);

  // Quote
  document.getElementById('newQuoteBtn').addEventListener('click', randomQuote);

  // Initial render
  setTimerMode('pomodoro');
  showSection('dashboard');
  updateStats();
  updateNotifBadge();

  // Keyboard: Enter to save
  document.getElementById('taskTitle').addEventListener('keydown', e => { if (e.key === 'Enter') saveTask(); });
  document.getElementById('assignTitle').addEventListener('keydown', e => { if (e.key === 'Enter') saveAssign(); });
}

document.addEventListener('DOMContentLoaded', init);
