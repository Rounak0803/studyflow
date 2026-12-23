(() => {
  "use strict";

  // =========================================================
  // Constants & Helpers
  // =========================================================
  const STORAGE_KEY = "studyflow_state_v1";
  const RING_RADIUS = 88;
  const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

  const DEFAULT_SUBJECTS = [
    "Computer Science",
    "Mathematics",
    "Operating Systems",
    "DBMS",
    "Machine Learning",
    "Physics",
    "English",
  ];

  const SUBJECT_PALETTE = [
    "#5558f6",
    "#10b981",
    "#f59e0b",
    "#ec4899",
    "#0ea5e9",
    "#8b5cf6",
    "#f97316",
  ];

  const TIMER_MODES = {
    focus: { label: "Focus time", minutes: 25, color: "var(--accent)" },
    short: { label: "Short break", minutes: 5, color: "var(--success)" },
    long: { label: "Long break", minutes: 15, color: "#0ea5e9" },
  };

  function getLocalDateKey(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function addDaysKey(offsetDays, baseDate = new Date()) {
    const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
    d.setDate(d.getDate() + offsetDays);
    return getLocalDateKey(d);
  }

  function parseLocalDate(dateKey) {
    if (!dateKey || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return null;
    const [y, m, d] = dateKey.split("-").map(Number);
    return new Date(y, m - 1, d);
  }

  function getStartOfWeek(date) {
    const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const day = d.getDay();
    const diff = day === 0 ? -6 : 1 - day;
    d.setDate(d.getDate() + diff);
    return d;
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function getSubjectColor(subject) {
    const key = String(subject || "General").trim().toLowerCase();
    let hash = 0;
    for (let i = 0; i < key.length; i++) {
      hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
    }
    return SUBJECT_PALETTE[hash % SUBJECT_PALETTE.length];
  }

  function makeId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return `t_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function createSampleTasks() {
    return [
      {
        id: makeId(),
        title: "Revise Binary Trees & BFS/DFS",
        subject: "Computer Science",
        dueDate: addDaysKey(0),
        priority: "high",
        duration: 60,
        notes: "Practice level-order traversal and recursion depth problems.",
        completed: false,
        createdAt: Date.now() - 400000,
        completedAt: null,
      },
      {
        id: makeId(),
        title: "Solve Linear Algebra eigenproblems",
        subject: "Mathematics",
        dueDate: addDaysKey(0),
        priority: "medium",
        duration: 45,
        notes: "Questions 1–8 from tutorial sheet.",
        completed: false,
        createdAt: Date.now() - 300000,
        completedAt: null,
      },
      {
        id: makeId(),
        title: "Summarize CPU Scheduling notes",
        subject: "Operating Systems",
        dueDate: addDaysKey(1),
        priority: "medium",
        duration: 35,
        notes: "Compare FCFS, SJF, and Round Robin turnaround time.",
        completed: false,
        createdAt: Date.now() - 200000,
        completedAt: null,
      },
      {
        id: makeId(),
        title: "Read Normalization (1NF to BCNF)",
        subject: "DBMS",
        dueDate: addDaysKey(2),
        priority: "low",
        duration: 30,
        notes: "",
        completed: false,
        createdAt: Date.now() - 100000,
        completedAt: null,
      },
      {
        id: makeId(),
        title: "Setup project folder & Git repo",
        subject: "Machine Learning",
        dueDate: addDaysKey(-1),
        priority: "low",
        duration: 20,
        notes: "Clean dataset structure ready.",
        completed: true,
        createdAt: Date.now() - 500000,
        completedAt: addDaysKey(0),
      },
    ];
  }

  function formatRelativeDue(dateKey, completed) {
    const today = getLocalDateKey();
    const tomorrow = addDaysKey(1);
    const yesterday = addDaysKey(-1);
    const dateObj = parseLocalDate(dateKey);

    if (!dateObj) return { label: "No date", cls: "" };
    if (dateKey === today) return { label: "Today", cls: completed ? "" : "tag-due-today" };
    if (dateKey === tomorrow) return { label: "Tomorrow", cls: "" };
    if (dateKey === yesterday) {
      return { label: completed ? "Yesterday" : "Overdue · Yesterday", cls: completed ? "" : "tag-due-overdue" };
    }

    const formatted = dateObj.toLocaleDateString(undefined, { month: "short", day: "numeric" });
    if (dateKey < today && !completed) {
      return { label: `Overdue · ${formatted}`, cls: "tag-due-overdue" };
    }
    return { label: formatted, cls: "" };
  }

  function formatMinutes(totalMins) {
    if (totalMins < 60) return `${totalMins}m`;
    const h = Math.floor(totalMins / 60);
    const m = totalMins % 60;
    return m === 0 ? `${h}h` : `${h}h ${m}m`;
  }

  // =========================================================
  // State & Persistence
  // =========================================================
  function getDefaultState() {
    const prefersDark =
      window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    return {
      initialized: true,
      theme: prefersDark ? "dark" : "light",
      dailyGoal: 4,
      tasks: createSampleTasks(),
      activityDates: [getLocalDateKey()],
      focusLogs: {},
      scratchpad: "",
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return getDefaultState();
      const parsed = JSON.parse(raw);
      return {
        initialized: true,
        theme: parsed.theme === "dark" ? "dark" : "light",
        dailyGoal: Math.max(1, Math.min(20, Number(parsed.dailyGoal) || 4)),
        tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
        activityDates: Array.isArray(parsed.activityDates) ? parsed.activityDates : [],
        focusLogs: parsed.focusLogs && typeof parsed.focusLogs === "object" ? parsed.focusLogs : {},
        scratchpad: typeof parsed.scratchpad === "string" ? parsed.scratchpad : "",
      };
    } catch {
      return getDefaultState();
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota or restricted-mode errors gracefully.
    }
  }

  function recordActivityToday() {
    const today = getLocalDateKey();
    if (!state.activityDates.includes(today)) {
      state.activityDates.push(today);
    }
  }

  function computeStreak() {
    const set = new Set(state.activityDates);
    const today = getLocalDateKey();
    let cursor = new Date();
    if (!set.has(today)) {
      cursor.setDate(cursor.getDate() - 1);
    }
    let streak = 0;
    while (set.has(getLocalDateKey(cursor))) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    }
    return streak;
  }

  let state = loadState();
  saveState();

  const ui = {
    view: "tasks",
    filter: "all",
    subject: "all",
    search: "",
    sort: "dueAsc",
    weekOffset: 0,
  };

  const timer = {
    mode: "focus",
    totalSeconds: TIMER_MODES.focus.minutes * 60,
    remainingSeconds: TIMER_MODES.focus.minutes * 60,
    running: false,
    intervalId: null,
    endTime: null,
  };

  let scratchpadSaveTimeout = null;

  // =========================================================
  // DOM References
  // =========================================================
  const el = {
    greetingText: document.getElementById("greetingText"),
    todayLabel: document.getElementById("todayLabel"),
    themeToggle: document.getElementById("themeToggle"),
    exportBtn: document.getElementById("exportBtn"),
    importInput: document.getElementById("importInput"),
    openAddBtn: document.getElementById("openAddBtn"),
    clearDoneBtn: document.getElementById("clearDoneBtn"),

    statTotal: document.getElementById("statTotal"),
    statPendingText: document.getElementById("statPendingText"),
    statDone: document.getElementById("statDone"),
    progressPercent: document.getElementById("progressPercent"),
    progressFill: document.getElementById("progressFill"),
    statFocus: document.getElementById("statFocus"),
    pomoSessionsToday: document.getElementById("pomoSessionsToday"),
    streakCount: document.getElementById("streakCount"),
    streakSub: document.getElementById("streakSub"),

    tabBtns: Array.from(document.querySelectorAll(".tab-btn")),
    tasksView: document.getElementById("tasksView"),
    weeklyView: document.getElementById("weeklyView"),
    subjectsView: document.getElementById("subjectsView"),

    searchInput: document.getElementById("searchInput"),
    subjectFilter: document.getElementById("subjectFilter"),
    sortSelect: document.getElementById("sortSelect"),
    filterChips: document.getElementById("filterChips"),
    taskList: document.getElementById("taskList"),

    weekRangeLabel: document.getElementById("weekRangeLabel"),
    prevWeekBtn: document.getElementById("prevWeekBtn"),
    thisWeekBtn: document.getElementById("thisWeekBtn"),
    nextWeekBtn: document.getElementById("nextWeekBtn"),
    weekGrid: document.getElementById("weekGrid"),

    subjectsGrid: document.getElementById("subjectsGrid"),

    timerModeBtns: document.getElementById("timerModeBtns"),
    timerRingProgress: document.getElementById("timerRingProgress"),
    timerDisplay: document.getElementById("timerDisplay"),
    timerStatus: document.getElementById("timerStatus"),
    timerMinusBtn: document.getElementById("timerMinusBtn"),
    timerPlusBtn: document.getElementById("timerPlusBtn"),
    timerTaskSelect: document.getElementById("timerTaskSelect"),
    timerStartBtn: document.getElementById("timerStartBtn"),
    timerResetBtn: document.getElementById("timerResetBtn"),

    goalDec: document.getElementById("goalDec"),
    goalInc: document.getElementById("goalInc"),
    goalTargetLabel: document.getElementById("goalTargetLabel"),
    goalText: document.getElementById("goalText"),
    goalFill: document.getElementById("goalFill"),

    scratchpadInput: document.getElementById("scratchpadInput"),
    scratchpadStatus: document.getElementById("scratchpadStatus"),

    taskModal: document.getElementById("taskModal"),
    taskForm: document.getElementById("taskForm"),
    modalTitle: document.getElementById("modalTitle"),
    taskId: document.getElementById("taskId"),
    taskTitle: document.getElementById("taskTitle"),
    taskSubject: document.getElementById("taskSubject"),
    taskDate: document.getElementById("taskDate"),
    taskPriority: document.getElementById("taskPriority"),
    taskDuration: document.getElementById("taskDuration"),
    taskNotes: document.getElementById("taskNotes"),
    subjectList: document.getElementById("subjectList"),
    closeModalBtn: document.getElementById("closeModalBtn"),
    cancelModalBtn: document.getElementById("cancelModalBtn"),

    confettiLayer: document.getElementById("confettiLayer"),
    toastContainer: document.getElementById("toastContainer"),
  };

  el.timerRingProgress.style.strokeDasharray = `${RING_CIRCUMFERENCE}`;
  el.scratchpadInput.value = state.scratchpad;

  // =========================================================
  // Feedback Utilities (Toast, Confetti, Web Audio Chime)
  // =========================================================
  function showToast(message, options = {}) {
    const toast = document.createElement("div");
    toast.className = "toast";

    const text = document.createElement("span");
    text.textContent = message;
    toast.appendChild(text);

    if (options.actionLabel && typeof options.onAction === "function") {
      const actionBtn = document.createElement("button");
      actionBtn.className = "toast-undo";
      actionBtn.type = "button";
      actionBtn.textContent = options.actionLabel;
      actionBtn.addEventListener("click", () => {
        options.onAction();
        toast.remove();
      });
      toast.appendChild(actionBtn);
    }

    el.toastContainer.appendChild(toast);
    setTimeout(() => toast.remove(), options.duration || 3600);
  }

  function popConfetti(sourceEl) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const rect = sourceEl
      ? sourceEl.getBoundingClientRect()
      : { left: window.innerWidth / 2, top: window.innerHeight / 3, width: 0, height: 0 };
    const cx = rect.left + (rect.width || 0) / 2;
    const cy = rect.top + (rect.height || 0) / 2;
    const colors = ["#5558f6", "#10b981", "#f59e0b", "#ec4899", "#0ea5e9"];

    for (let i = 0; i < 12; i++) {
      const dot = document.createElement("span");
      dot.className = "confetti-dot";
      const angle = (Math.PI * 2 * i) / 12 + (Math.random() - 0.5) * 0.4;
      const dist = 34 + Math.random() * 44;
      dot.style.left = `${cx}px`;
      dot.style.top = `${cy}px`;
      dot.style.backgroundColor = colors[i % colors.length];
      dot.style.setProperty("--dx", `${Math.cos(angle) * dist}px`);
      dot.style.setProperty("--dy", `${Math.sin(angle) * dist - 16}px`);
      dot.style.setProperty("--rot", `${Math.round(Math.random() * 360)}deg`);
      el.confettiLayer.appendChild(dot);
      setTimeout(() => dot.remove(), 800);
    }
  }

  function playChime() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const notes = [523.25, 659.25, 783.99];
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = freq;
        const start = ctx.currentTime + i * 0.14;
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.exponentialRampToValueAtTime(0.14, start + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.45);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.46);
      });
    } catch {
      // Ignore audio errors if blocked by browser autoplay policy.
    }
  }
  
// =========================================================
// Rendering
// =========================================================
function applyTheme() {
  document.documentElement.setAttribute("data-theme", state.theme);
}

function renderHeader() {
  const now = new Date();
  const hour = now.getHours();
  let greeting = "Good evening — wrap up strong.";
  if (hour < 12) greeting = "Good morning — plan your focus.";
  else if (hour < 17) greeting = "Good afternoon — keep your momentum.";

  el.greetingText.textContent = greeting;
  el.todayLabel.textContent = now.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

function renderStats() {
  const total = state.tasks.length;
  const completed = state.tasks.filter((t) => t.completed).length;
  const pending = total - completed;
  const pct = total === 0 ? 0 : Math.round((completed / total) * 100);

  const todayKey = getLocalDateKey();
  const todayLog = state.focusLogs[todayKey] || { minutes: 0, sessions: 0 };
  const streak = computeStreak();

  const completedToday = state.tasks.filter(
    (t) => t.completed && t.completedAt === todayKey
  ).length;
  const goalPct = Math.min(100, Math.round((completedToday / state.dailyGoal) * 100));

  el.statTotal.textContent = String(total);
  el.statPendingText.textContent = `${pending} pending`;
  el.statDone.textContent = String(completed);
  el.progressPercent.textContent = `${pct}%`;
  el.progressFill.style.width = `${pct}%`;

  el.statFocus.textContent = formatMinutes(todayLog.minutes);
  el.pomoSessionsToday.textContent =
    todayLog.sessions === 1 ? "1 focus session" : `${todayLog.sessions} focus sessions`;

  el.streakCount.textContent = String(streak);
  el.streakSub.textContent =
    streak > 0 ? "Keep the chain going!" : "Complete a task to start";

  el.goalTargetLabel.textContent = `${state.dailyGoal} ${state.dailyGoal === 1 ? "task" : "tasks"}`;
  el.goalText.textContent =
    completedToday >= state.dailyGoal
      ? `Goal reached! (${completedToday}/${state.dailyGoal} completed today)`
      : `${completedToday} of ${state.dailyGoal} tasks completed today`;
  el.goalFill.style.width = `${goalPct}%`;
}

function renderSubjectControls() {
  const taskSubjects = Array.from(new Set(state.tasks.map((t) => t.subject).filter(Boolean))).sort();
  const prevFilter = ui.subject;

  el.subjectFilter.innerHTML =
    '<option value="all">All Subjects</option>' +
    taskSubjects
      .map((s) => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`)
      .join("");

  ui.subject = taskSubjects.includes(prevFilter) ? prevFilter : "all";
  el.subjectFilter.value = ui.subject;

  const mergedSuggestions = Array.from(new Set([...DEFAULT_SUBJECTS, ...taskSubjects])).sort();
  el.subjectList.innerHTML = mergedSuggestions
    .map((s) => `<option value="${escapeHtml(s)}"></option>`)
    .join("");

  const prevTask = el.timerTaskSelect.value;
  const pendingTasks = state.tasks.filter((t) => !t.completed);
  el.timerTaskSelect.innerHTML =
    '<option value="">General focus session</option>' +
    pendingTasks
      .map((t) => `<option value="${escapeHtml(t.id)}">${escapeHtml(t.title)}</option>`)
      .join("");

  if (pendingTasks.some((t) => t.id === prevTask)) {
    el.timerTaskSelect.value = prevTask;
  }
}

function getFilteredTasks() {
  const todayKey = getLocalDateKey();
  const q = ui.search.trim().toLowerCase();
  const priorityRank = { high: 0, medium: 1, low: 2 };

  return state.tasks
    .filter((task) => {
      if (ui.filter === "pending" && task.completed) return false;
      if (ui.filter === "completed" && !task.completed) return false;
      if (ui.filter === "today" && (task.completed || task.dueDate !== todayKey)) return false;
      if (ui.filter === "overdue" && (task.completed || !task.dueDate || task.dueDate >= todayKey)) return false;
      if (ui.subject !== "all" && task.subject !== ui.subject) return false;
      if (q) {
        const hay = `${task.title} ${task.subject} ${task.notes || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      switch (ui.sort) {
        case "priority":
          return (priorityRank[a.priority] ?? 3) - (priorityRank[b.priority] ?? 3) ||
            (a.dueDate || "").localeCompare(b.dueDate || "");
        case "duration":
          return (a.duration || 0) - (b.duration || 0);
        case "newest":
          return (b.createdAt || 0) - (a.createdAt || 0);
        case "dueAsc":
        default:
          return (a.dueDate || "9999-99-99").localeCompare(b.dueDate || "9999-99-99") ||
            (priorityRank[a.priority] ?? 3) - (priorityRank[b.priority] ?? 3);
      }
    });
}

function renderTasksView() {
  const items = getFilteredTasks();
  if (items.length === 0) {
    const hasAny = state.tasks.length > 0;
    el.taskList.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">${hasAny ? "🔍" : "📚"}</div>
        <h3>${hasAny ? "No matching tasks" : "Your study plan is empty"}</h3>
        <p>${
          hasAny
            ? "Try adjusting your search, subject, or status filter."
            : "Create your first task to start planning your study sessions."
        }</p>
        <div class="empty-actions">
          ${
            hasAny
              ? '<button class="btn btn-ghost btn-sm" id="clearFiltersBtn">Clear Filters</button>'
              : '<button class="btn btn-primary btn-sm" id="emptyAddBtn">+ Add Task</button>'
          }
        </div>
      </div>
    `;

    const clearBtn = document.getElementById("clearFiltersBtn");
    if (clearBtn) clearBtn.addEventListener("click", resetFilters);
    const addBtn = document.getElementById("emptyAddBtn");
    if (addBtn) addBtn.addEventListener("click", () => openTaskModal());
    return;
  }

  el.taskList.innerHTML = items.map(renderTaskCard).join("");
}

function renderTaskCard(task) {
  const due = formatRelativeDue(task.dueDate, task.completed);
  const subjectColor = getSubjectColor(task.subject);
  const priorityClass = `tag-priority-${task.priority || "medium"}`;
  const priorityLabel =
    (task.priority || "medium").charAt(0).toUpperCase() + (task.priority || "medium").slice(1);

  return `
    <article class="task-card ${task.completed ? "is-completed" : ""}" data-id="${escapeHtml(task.id)}">
      <button class="check-btn" type="button" data-action="toggle" aria-label="${task.completed ? "Mark as pending" : "Mark as completed"}" aria-pressed="${task.completed}">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="20 6 9 17 4 12" />
        </svg>
      </button>

      <div class="task-body">
        <h3 class="task-title">${escapeHtml(task.title)}</h3>
        ${task.notes ? `<p class="task-notes">${escapeHtml(task.notes)}</p>` : ""}
        <div class="task-tags">
          <span class="tag">
            <span class="tag-dot" style="background:${subjectColor}"></span>
            ${escapeHtml(task.subject || "General")}
          </span>
          <span class="tag ${priorityClass}">${escapeHtml(priorityLabel)}</span>
          <span class="tag ${due.cls}">${escapeHtml(due.label)}</span>
          ${task.duration ? `<span class="tag">${escapeHtml(String(task.duration))}m</span>` : ""}
        </div>
      </div>

      <div class="task-actions">
        <button class="task-action-btn" type="button" data-action="edit" aria-label="Edit task" title="Edit">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 20h9" />
            <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
          </svg>
        </button>
        <button class="task-action-btn delete" type="button" data-action="delete" aria-label="Delete task" title="Delete">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="3 6 5 6 21 6" />
            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
            <line x1="10" y1="11" x2="10" y2="17" />
            <line x1="14" y1="11" x2="14" y2="17" />
          </svg>
        </button>
      </div>
    </article>
  `;
}

function renderWeeklyView() {
  const base = new Date();
  base.setDate(base.getDate() + ui.weekOffset * 7);
  const start = getStartOfWeek(base);
  const days = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    days.push(d);
  }

  const end = days[6];
  const rangeFormatter = { month: "short", day: "numeric" };
  el.weekRangeLabel.textContent = `${start.toLocaleDateString(undefined, rangeFormatter)} – ${end.toLocaleDateString(undefined, rangeFormatter)}, ${end.getFullYear()}`;

  const todayKey = getLocalDateKey();
  const dayNames = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

  el.weekGrid.innerHTML = days
    .map((d, idx) => {
      const key = getLocalDateKey(d);
      const dayTasks = state.tasks
        .filter((t) => t.dueDate === key)
        .sort((a, b) => (a.completed === b.completed ? 0 : a.completed ? 1 : -1));

      const pills = dayTasks.length
        ? dayTasks
            .map(
              (t) => `
                <button class="day-task-pill ${t.completed ? "done" : ""}" type="button" data-action="edit-task" data-id="${escapeHtml(t.id)}">
                  <span class="tag-dot" style="background:${getSubjectColor(t.subject)}"></span>
                  <span class="day-task-title">${escapeHtml(t.title)}</span>
                </button>
              `
            )
            .join("")
        : '<p class="day-empty">No tasks</p>';

      return `
        <div class="day-card ${key === todayKey ? "is-today" : ""}">
          <div class="day-head">
            <div>
              <div class="day-name">${dayNames[idx]}${key === todayKey ? " · Today" : ""}</div>
              <div class="day-date">${d.toLocaleDateString(undefined, rangeFormatter)}</div>
            </div>
            <button class="day-add-btn" type="button" data-action="add-on-day" data-date="${key}" aria-label="Add task on ${key}" title="Add task">+</button>
          </div>
          <div class="day-items">${pills}</div>
        </div>
      `;
    })
    .join("");
}

function renderSubjectsView() {
  const bySubject = new Map();
  state.tasks.forEach((t) => {
    const key = t.subject || "General";
    if (!bySubject.has(key)) bySubject.set(key, []);
    bySubject.get(key).push(t);
  });

  if (bySubject.size === 0) {
    el.subjectsGrid.innerHTML = `
      <div class="empty-state" style="grid-column:1/-1">
        <div class="empty-state-icon">📘</div>
        <h3>No subjects yet</h3>
        <p>Add tasks with subjects to see progress here.</p>
      </div>
    `;
    return;
  }

  const cards = Array.from(bySubject.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([subject, tasks]) => {
      const total = tasks.length;
      const done = tasks.filter((t) => t.completed).length;
      const pct = total === 0 ? 0 : Math.round((done / total) * 100);
      const color = getSubjectColor(subject);

      return `
        <button class="subject-card" type="button" data-action="filter-subject" data-subject="${escapeHtml(subject)}">
          <div class="subject-top">
            <div class="subject-name-wrap">
              <span class="tag-dot" style="background:${color}"></span>
              <span>${escapeHtml(subject)}</span>
            </div>
            <span class="subject-pct">${pct}%</span>
          </div>
          <div class="mini-progress">
            <div class="mini-progress-fill" style="width:${pct}%; background:${color}"></div>
          </div>
          <div class="subject-stats" style="margin-top:8px">${done} of ${total} ${total === 1 ? "task" : "tasks"} completed</div>
        </button>
      `;
    })
    .join("");

  el.subjectsGrid.innerHTML = cards;
}

function renderTimer() {
  const mins = Math.floor(timer.remainingSeconds / 60);
  const secs = timer.remainingSeconds % 60;
  el.timerDisplay.textContent = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;

  const total = timer.totalSeconds || 1;
  const elapsedRatio = Math.min(1, Math.max(0, 1 - timer.remainingSeconds / total));
  el.timerRingProgress.style.strokeDashoffset = String(RING_CIRCUMFERENCE * (1 - elapsedRatio));
  el.timerRingProgress.style.stroke = TIMER_MODES[timer.mode].color;

  const selectedTask = state.tasks.find((t) => t.id === el.timerTaskSelect.value);
  if (timer.running) {
    el.timerStatus.textContent = selectedTask ? `Focusing: ${selectedTask.title}` : TIMER_MODES[timer.mode].label;
  } else if (timer.remainingSeconds === timer.totalSeconds) {
    el.timerStatus.textContent = "Ready to focus";
  } else if (timer.remainingSeconds === 0) {
    el.timerStatus.textContent = "Session complete!";
  } else {
    el.timerStatus.textContent = "Paused";
  }

  el.timerStartBtn.textContent = timer.running ? "Pause" : timer.remainingSeconds === 0 ? "Restart" : "Start";
}

function renderAll() {
  applyTheme();
  renderHeader();
  renderStats();
  renderSubjectControls();
  renderTasksView();
  renderWeeklyView();
  renderSubjectsView();
  renderTimer();
}
  
  // =========================================================
  // Task Operations
  // =========================================================
  function findTask(id) {
    return state.tasks.find((t) => t.id === id) || null;
  }

  function toggleTask(id, sourceEl) {
    const task = findTask(id);
    if (!task) return;

    task.completed = !task.completed;
    task.completedAt = task.completed ? getLocalDateKey() : null;

    if (task.completed) {
      recordActivityToday();
      popConfetti(sourceEl);
    }

    saveState();
    renderAll();
  }

  function deleteTask(id) {
    const index = state.tasks.findIndex((t) => t.id === id);
    if (index === -1) return;

    const [removed] = state.tasks.splice(index, 1);
    saveState();
    renderAll();

    showToast("Task deleted", {
      actionLabel: "Undo",
      onAction: () => {
        state.tasks.splice(index, 0, removed);
        saveState();
        renderAll();
      },
    });
  }

  function clearCompleted() {
    const completed = state.tasks.filter((t) => t.completed);
    if (completed.length === 0) {
      showToast("No completed tasks to clear");
      return;
    }

    state.tasks = state.tasks.filter((t) => !t.completed);
    saveState();
    renderAll();

    showToast(`Cleared ${completed.length} completed ${completed.length === 1 ? "task" : "tasks"}`, {
      actionLabel: "Undo",
      onAction: () => {
        state.tasks = state.tasks.concat(completed);
        saveState();
        renderAll();
      },
    });
  }

  // =========================================================
  // Modal
  // =========================================================
  function openTaskModal(task = null, prefillDate = null) {
    el.taskForm.reset();
    el.taskId.value = "";

    if (task) {
      el.modalTitle.textContent = "Edit Study Task";
      el.taskId.value = task.id;
      el.taskTitle.value = task.title;
      el.taskSubject.value = task.subject;
      el.taskDate.value = task.dueDate;
      el.taskPriority.value = task.priority || "medium";
      el.taskDuration.value = task.duration || 45;
      el.taskNotes.value = task.notes || "";
    } else {
      el.modalTitle.textContent = "New Study Task";
      el.taskDate.value = prefillDate || getLocalDateKey();
      el.taskPriority.value = "medium";
      el.taskDuration.value = 45;
    }

    el.taskModal.hidden = false;
    setTimeout(() => el.taskTitle.focus(), 30);
  }

  function closeTaskModal() {
    el.taskModal.hidden = true;
    el.taskId.value = "";
  }

  function handleTaskSubmit(event) {
    event.preventDefault();

    const title = el.taskTitle.value.trim();
    const subject = el.taskSubject.value.trim();
    const dueDate = el.taskDate.value;
    const priority = el.taskPriority.value;
    const duration = Number(el.taskDuration.value) || 45;
    const notes = el.taskNotes.value.trim();

    if (!title || !subject || !dueDate) {
      showToast("Please fill in title, subject, and due date");
      return;
    }

    const id = el.taskId.value;
    if (id) {
      const task = findTask(id);
      if (task) {
        task.title = title;
        task.subject = subject;
        task.dueDate = dueDate;
        task.priority = priority;
        task.duration = duration;
        task.notes = notes;
        showToast("Task updated");
      }
    } else {
      state.tasks.push({
        id: makeId(),
        title,
        subject,
        dueDate,
        priority,
        duration,
        notes,
        completed: false,
        createdAt: Date.now(),
        completedAt: null,
      });
      showToast("Task added");
    }

    saveState();
    closeTaskModal();
    renderAll();
  }

  // =========================================================
  // Filters
  // =========================================================
  function resetFilters() {
    ui.filter = "all";
    ui.subject = "all";
    ui.search = "";
    el.searchInput.value = "";
    el.subjectFilter.value = "all";
    el.filterChips.querySelectorAll(".chip").forEach((chip) => {
      chip.classList.toggle("is-active", chip.dataset.filter === "all");
    });
    renderTasksView();
  }

  // =========================================================
  // Pomodoro Timer
  // =========================================================
  function setTimerMode(mode) {
    if (!TIMER_MODES[mode]) return;
    stopTimer();
    timer.mode = mode;
    const minutes = TIMER_MODES[mode].minutes;
    timer.totalSeconds = minutes * 60;
    timer.remainingSeconds = minutes * 60;

    el.timerModeBtns.querySelectorAll(".mode-pill").forEach((pill) => {
      pill.classList.toggle("is-active", pill.dataset.mode === mode);
    });

    renderTimer();
  }

  function startTimer() {
    if (timer.running) {
      stopTimer();
      renderTimer();
      return;
    }

    if (timer.remainingSeconds <= 0) {
      timer.remainingSeconds = timer.totalSeconds;
    }

    timer.running = true;
    timer.endTime = Date.now() + timer.remainingSeconds * 1000;

    timer.intervalId = setInterval(() => {
      const remaining = Math.round((timer.endTime - Date.now()) / 1000);
      timer.remainingSeconds = Math.max(0, remaining);
      renderTimer();

      if (timer.remainingSeconds <= 0) {
        completeTimerSession();
      }
    }, 250);

    renderTimer();
  }

  function stopTimer() {
    if (timer.intervalId) {
      clearInterval(timer.intervalId);
      timer.intervalId = null;
    }
    timer.running = false;
    timer.endTime = null;
  }

  function resetTimer() {
    stopTimer();
    timer.remainingSeconds = timer.totalSeconds;
    renderTimer();
  }

  function completeTimerSession() {
    stopTimer();
    timer.remainingSeconds = 0;
    playChime();
    popConfetti(el.timerStartBtn);

    if (timer.mode === "focus") {
      const todayKey = getLocalDateKey();
      const log = state.focusLogs[todayKey] || { minutes: 0, sessions: 0 };
      log.minutes += Math.round(timer.totalSeconds / 60);
      log.sessions += 1;
      state.focusLogs[todayKey] = log;
      recordActivityToday();
      saveState();
      showToast("Focus session complete! 🎉");
    } else {
      showToast("Break complete — back to focus?");
    }

    renderAll();
  }

  function adjustTimer(deltaMinutes) {
    if (timer.running) return;
    const next = Math.max(1, Math.round(timer.totalSeconds / 60) + deltaMinutes);
    timer.totalSeconds = next * 60;
    timer.remainingSeconds = next * 60;
    renderTimer();
  }

  // =========================================================
  // Goal Controls
  // =========================================================
  function adjustGoal(delta) {
    state.dailyGoal = Math.max(1, Math.min(20, state.dailyGoal + delta));
    saveState();
    renderStats();
  }

  // =========================================================
  // Import / Export
  // =========================================================
  function exportData() {
    const payload = JSON.stringify(state, null, 2);
    const blob = new Blob([payload], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `studyflow-backup-${getLocalDateKey()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast("Backup exported");
  }

  function handleImport(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!parsed || typeof parsed !== "object") throw new Error("Invalid file");

        state = {
          initialized: true,
          theme: parsed.theme === "dark" ? "dark" : "light",
          dailyGoal: Math.max(1, Math.min(20, Number(parsed.dailyGoal) || 4)),
          tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
          activityDates: Array.isArray(parsed.activityDates) ? parsed.activityDates : [],
          focusLogs: parsed.focusLogs && typeof parsed.focusLogs === "object" ? parsed.focusLogs : {},
          scratchpad: typeof parsed.scratchpad === "string" ? parsed.scratchpad : "",
        };
        saveState();
        el.scratchpadInput.value = state.scratchpad;
        renderAll();
        showToast("Backup imported");
      } catch {
        showToast("Could not import file — invalid JSON");
      } finally {
        el.importInput.value = "";
      }
    };
    reader.readAsText(file);
  }

  // =========================================================
  // Scratchpad
  // =========================================================
  function handleScratchpadInput() {
    state.scratchpad = el.scratchpadInput.value;
    el.scratchpadStatus.textContent = "Saving…";
    el.scratchpadStatus.classList.add("saving");

    clearTimeout(scratchpadSaveTimeout);
    scratchpadSaveTimeout = setTimeout(() => {
      saveState();
      el.scratchpadStatus.textContent = "Saved";
      el.scratchpadStatus.classList.remove("saving");
    }, 500);
  }

  // =========================================================
  // Event Wiring
  // =========================================================
  function wireEvents() {
    // Theme
    el.themeToggle.addEventListener("click", () => {
      state.theme = state.theme === "dark" ? "light" : "dark";
      saveState();
      applyTheme();
    });

    // Export / Import
    el.exportBtn.addEventListener("click", exportData);
    el.importInput.addEventListener("change", handleImport);

    // Add task
    el.openAddBtn.addEventListener("click", () => openTaskModal());

    // Clear completed
    el.clearDoneBtn.addEventListener("click", clearCompleted);

    // Tabs
    el.tabBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const view = btn.dataset.view;
        ui.view = view;

        el.tabBtns.forEach((b) => {
          const active = b === btn;
          b.classList.toggle("is-active", active);
          b.setAttribute("aria-selected", String(active));
        });

        el.tasksView.hidden = view !== "tasks";
        el.weeklyView.hidden = view !== "weekly";
        el.subjectsView.hidden = view !== "subjects";

        if (view === "weekly") renderWeeklyView();
        if (view === "subjects") renderSubjectsView();
      });
    });

    // Search
    el.searchInput.addEventListener("input", () => {
      ui.search = el.searchInput.value;
      renderTasksView();
    });

    // Subject filter
    el.subjectFilter.addEventListener("change", () => {
      ui.subject = el.subjectFilter.value;
      renderTasksView();
    });

    // Sort
    el.sortSelect.addEventListener("change", () => {
      ui.sort = el.sortSelect.value;
      renderTasksView();
    });

    // Status chips
    el.filterChips.addEventListener("click", (event) => {
      const chip = event.target.closest(".chip");
      if (!chip) return;
      ui.filter = chip.dataset.filter;
      el.filterChips.querySelectorAll(".chip").forEach((c) => {
        c.classList.toggle("is-active", c === chip);
      });
      renderTasksView();
    });

    // Task list (event delegation)
    el.taskList.addEventListener("click", (event) => {
      const btn = event.target.closest("[data-action]");
      if (!btn) return;
      const card = btn.closest(".task-card");
      const id = card && card.dataset.id;
      if (!id) return;

      const action = btn.dataset.action;
      if (action === "toggle") {
        toggleTask(id, btn);
      } else if (action === "edit") {
        const task = findTask(id);
        if (task) openTaskModal(task);
      } else if (action === "delete") {
        deleteTask(id);
      }
    });

    // Weekly navigation
    el.prevWeekBtn.addEventListener("click", () => {
      ui.weekOffset -= 1;
      renderWeeklyView();
    });
    el.nextWeekBtn.addEventListener("click", () => {
      ui.weekOffset += 1;
      renderWeeklyView();
    });
    el.thisWeekBtn.addEventListener("click", () => {
      ui.weekOffset = 0;
      renderWeeklyView();
    });

    // Week grid (delegation)
    el.weekGrid.addEventListener("click", (event) => {
      const btn = event.target.closest("[data-action]");
      if (!btn) return;
      const action = btn.dataset.action;
      if (action === "add-on-day") {
        openTaskModal(null, btn.dataset.date);
      } else if (action === "edit-task") {
        const task = findTask(btn.dataset.id);
        if (task) openTaskModal(task);
      }
    });

    // Subjects grid (delegation)
    el.subjectsGrid.addEventListener("click", (event) => {
      const card = event.target.closest('[data-action="filter-subject"]');
      if (!card) return;
      const subject = card.dataset.subject;
      ui.subject = subject;
      el.subjectFilter.value = subject;

      el.tabBtns.forEach((b) => {
        const active = b.dataset.view === "tasks";
        b.classList.toggle("is-active", active);
        b.setAttribute("aria-selected", String(active));
      });
      el.tasksView.hidden = false;
      el.weeklyView.hidden = true;
      el.subjectsView.hidden = true;

      renderTasksView();
    });

    // Timer modes
    el.timerModeBtns.addEventListener("click", (event) => {
      const pill = event.target.closest(".mode-pill");
      if (!pill) return;
      setTimerMode(pill.dataset.mode);
    });

    // Timer controls
    el.timerStartBtn.addEventListener("click", startTimer);
    el.timerResetBtn.addEventListener("click", resetTimer);
    el.timerMinusBtn.addEventListener("click", () => adjustTimer(-5));
    el.timerPlusBtn.addEventListener("click", () => adjustTimer(5));

    // Goal stepper
    el.goalDec.addEventListener("click", () => adjustGoal(-1));
    el.goalInc.addEventListener("click", () => adjustGoal(1));

    // Scratchpad
    el.scratchpadInput.addEventListener("input", handleScratchpadInput);

    // Modal
    el.taskForm.addEventListener("submit", handleTaskSubmit);
    el.closeModalBtn.addEventListener("click", closeTaskModal);
    el.cancelModalBtn.addEventListener("click", closeTaskModal);
    el.taskModal.addEventListener("click", (event) => {
      if (event.target === el.taskModal) closeTaskModal();
    });

    // Keyboard shortcuts
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !el.taskModal.hidden) {
        closeTaskModal();
        return;
      }

      const target = event.target;
      const isTyping =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if (isTyping) return;

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        el.searchInput.focus();
        el.searchInput.select();
        return;
      }

      if (event.key.toLowerCase() === "n" && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault();
        if (el.taskModal.hidden) openTaskModal();
      }
    });
  }

  // =========================================================
  // Init
  // =========================================================
  function init() {
    applyTheme();
    wireEvents();
    renderAll();

    // Refresh relative date labels at midnight
    const now = new Date();
    const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const ms = nextMidnight.getTime() - now.getTime();
    setTimeout(() => {
      renderAll();
    }, ms + 1000);
  }

  init();
})();