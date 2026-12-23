(() => {
  "use strict";

  // =========================================================
  // Constants & Helpers
  // =========================================================
  const STORAGE_KEY = "studyflow_state_v1";
  const ORIGINAL_TITLE = document.title;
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
    const diff = day === 0 ? -6 : 1 - day; // Monday start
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
    const rect = sourceEl ? sourceEl.getBoundingClientRect() : { left: window.innerWidth / 2, top: window.innerHeight / 3 };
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
        
