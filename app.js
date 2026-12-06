const GROUPS = [
  { id: "focus", label: "Jetzt wichtig", dot: "focus-dot" },
  { id: "next", label: "Als Nächstes", dot: "next-dot" },
  { id: "later", label: "Irgendwann", dot: "later-dot" },
];
const LEGACY_STORAGE_KEY = "klar.todos.v1";

// Repository boundary: the UI can later switch to IndexedDB or a synchronized
// service without changing the app views.
const todoRepository = {
  async list() {
    const response = await fetch("/api/todos", { cache: "no-store" });
    if (!response.ok) throw new Error("Aufgaben konnten nicht geladen werden.");
    const saved = await response.json();
    const todos = Array.isArray(saved.todos) ? saved.todos : [];
    if (todos.length === 0) {
      try {
        const previous = JSON.parse(localStorage.getItem(LEGACY_STORAGE_KEY) ?? "[]");
        if (Array.isArray(previous) && previous.length) {
          const migrated = previous.filter((todo) => todo && typeof todo.id === "string" && typeof todo.title === "string" && GROUPS.some((group) => group.id === todo.group)).map((todo) => ({ id: todo.id, title: todo.title.slice(0, 120), group: todo.group, completed: Boolean(todo.completed) }));
          if (migrated.length) { await this.save(migrated); localStorage.removeItem(LEGACY_STORAGE_KEY); return migrated; }
        }
      } catch { /* No legacy data to migrate. */ }
    }
    return todos;
  },
  async save(todos) {
    const response = await fetch("/api/todos", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ version: 1, todos }) });
    if (!response.ok) throw new Error("Aufgaben konnten nicht gespeichert werden.");
  },
};

const state = { todos: [], view: "all", query: "", reverse: false, editing: null, toastTimer: null, installPrompt: null, saveQueue: Promise.resolve() };
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const list = $("#task-list");
const dialog = $("#task-dialog");
const form = $("#task-form");
const input = $("#task-input");
const toast = $("#toast");

function escapeHTML(value) {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}

function groupFor(id) { return GROUPS.find((group) => group.id === id); }
function activeTodos() { return state.todos.filter((todo) => !todo.completed); }
function visibleTodos() {
  let todos = state.todos;
  if (state.view === "completed") todos = todos.filter((todo) => todo.completed);
  else {
    todos = todos.filter((todo) => !todo.completed);
    if (GROUPS.some((group) => group.id === state.view)) todos = todos.filter((todo) => todo.group === state.view);
  }
  const query = state.query.trim().toLocaleLowerCase("de");
  if (query) todos = todos.filter((todo) => todo.title.toLocaleLowerCase("de").includes(query));
  return todos;
}

function setView(view) {
  state.view = view;
  const names = { all: "Alle Aufgaben", completed: "Erledigt", focus: "Jetzt wichtig", next: "Als Nächstes", later: "Irgendwann" };
  const titles = { all: "Alles im Blick", completed: "Schon geschafft", focus: "Das zählt jetzt", next: "Für den nächsten Schritt", later: "Ohne Eile" };
  const subtitles = { all: "Sortiere deinen Kopf. Der Rest kommt Schritt für Schritt.", completed: "Jeder kleine Schritt ist ein Schritt nach vorn.", focus: "Eine Sache, die deine Aufmerksamkeit verdient.", next: "Das kommt dran, wenn du so weit bist.", later: "Gute Ideen laufen nicht weg. Sie warten hier auf dich." };
  $("#breadcrumb-current").textContent = names[view];
  $("#page-title").innerHTML = `${titles[view]}<span class="title-period">.</span>`;
  $("#page-subtitle").textContent = subtitles[view];
  $("#list-title").textContent = view === "completed" ? "Erledigte Aufgaben" : view === "all" ? "Offene Aufgaben" : names[view];
  $$(".nav-item").forEach((item) => item.classList.toggle("active", item.dataset.view === view));
  render();
}

function render() {
  const open = activeTodos();
  const done = state.todos.filter((todo) => todo.completed);
  $("#count-all").textContent = open.length;
  $("#count-done").textContent = done.length;
  GROUPS.forEach((group) => {
    const count = open.filter((todo) => todo.group === group.id).length;
    $(`#count-${group.id}`).textContent = count;
    $(`#summary-${group.id}`).textContent = count;
  });
  const focusDone = state.todos.filter((todo) => todo.group === "focus" && todo.completed).length;
  const focusTotal = state.todos.filter((todo) => todo.group === "focus").length;
  $("#progress-label").textContent = `${focusDone} von ${focusTotal}`;
  $("#progress-fill").style.width = focusTotal ? `${(focusDone / focusTotal) * 100}%` : "0%";
  const allDone = state.todos.length > 0 && done.length === state.todos.length;
  $("#focus-message").innerHTML = allDone ? "Gut gemacht.<br />Du bist dran geblieben." : "Du hast Raum<br />für das Wesentliche.";
  $("#focus-copy").textContent = allDone ? "Jede Aufgabe erledigt. Genieß den freien Kopf." : open.some((todo) => todo.group === "focus") ? "Hier wartet etwas Wichtiges auf deine Aufmerksamkeit." : "Wähle eine wichtige Aufgabe und bring sie in Ruhe zu Ende.";
  $("#groups-foot-copy").textContent = open.length ? "Jede Aufgabe hat ihren Platz." : "Alles hat seinen Platz. Ganz ohne Druck.";
  $("#open-total").textContent = state.view === "completed" ? done.length : open.length;

  const visible = visibleTodos();
  const isEmpty = visible.length === 0;
  $("#empty-state").hidden = !isEmpty;
  $("#quick-add").hidden = state.view === "completed";
  if (isEmpty) {
    $("#empty-title").textContent = state.query ? "Nichts gefunden." : state.view === "completed" ? "Noch nichts abgehakt." : open.length ? "Hier ist gerade alles ruhig." : "Ein freier Kopf beginnt hier.";
    $("#empty-copy").textContent = state.query ? "Probier einen anderen Suchbegriff." : state.view === "completed" ? "Abgehakte Aufgaben findest du hier wieder." : state.view !== "all" ? "In dieser Gruppe liegen gerade keine offenen Aufgaben." : "Schreib auf, was dich beschäftigt. Du entscheidest später, was zuerst kommt.";
    $("#empty-add").hidden = state.view === "completed" || Boolean(state.query) || (state.view !== "all" && open.length > 0);
  }

  if (state.view === "completed") {
    list.innerHTML = visible.length ? `<section class="group-section"><div class="group-heading"><span class="group-dot later-dot"></span>ABGEHAKT<span class="group-count">${visible.length}</span></div>${visible.map((todo) => renderTodo(todo)).join("")}</section>` : "";
    return;
  }
  const groups = GROUPS.slice();
  if (state.reverse) groups.reverse();
  list.innerHTML = groups.map((group) => {
    const todos = visible.filter((todo) => todo.group === group.id);
    if (!todos.length) return "";
    return `<section class="group-section"><div class="group-heading"><span class="group-dot ${group.dot}"></span>${group.label.toLocaleUpperCase("de")}<span class="group-count">${todos.length}</span></div>${todos.map((todo) => renderTodo(todo)).join("")}</section>`;
  }).join("");
}

function renderTodo(todo) {
  const group = groupFor(todo.group);
  const options = GROUPS.map((item) => `<option value="${item.id}" ${item.id === todo.group ? "selected" : ""}>${item.label}</option>`).join("");
  return `<div class="task-row ${todo.completed ? "completed" : ""}" data-id="${escapeHTML(todo.id)}"><button class="check-button" data-action="complete" aria-label="${todo.completed ? "Als offen markieren" : "Als erledigt markieren"}"><svg viewBox="0 0 24 24"><path d="m5 12 4 4L19 6"/></svg></button><span class="task-title" title="${escapeHTML(todo.title)}">${escapeHTML(todo.title)}</span><div class="row-actions"><select class="row-group-select" aria-label="Wichtigkeit ändern">${options}</select><button class="more-button" data-action="menu" aria-label="Weitere Aktionen">···</button></div></div>`;
}

function persist() {
  state.saveQueue = state.saveQueue.catch(() => {}).then(() => todoRepository.save([...state.todos])).catch(() => showToast("JSON-Datei konnte nicht gespeichert werden."));
  render();
}

function openDialog(todo = null) {
  state.editing = todo?.id ?? null;
  $("#dialog-title").textContent = todo ? "Aufgabe bearbeiten" : "Neue Aufgabe";
  input.value = todo?.title ?? "";
  const selected = todo?.group ?? (GROUPS.some((group) => group.id === state.view) ? state.view : "focus");
  $$('[name="priority"]').forEach((radio) => { radio.checked = radio.value === selected; radio.closest(".priority-option").classList.toggle("selected", radio.checked); });
  dialog.showModal();
  requestAnimationFrame(() => input.focus());
}

function showToast(message) {
  clearTimeout(state.toastTimer);
  toast.textContent = message;
  toast.classList.add("show");
  state.toastTimer = setTimeout(() => toast.classList.remove("show"), 2100);
}

function closeMenus() { $$(".task-menu").forEach((menu) => menu.remove()); }

function toggleMenu(row, todo) {
  closeMenus();
  const menu = document.createElement("div");
  menu.className = "task-menu";
  menu.innerHTML = `<button data-menu-action="edit">Bearbeiten</button><button data-menu-action="${todo.completed ? "restore" : "complete"}">${todo.completed ? "Wieder öffnen" : "Als erledigt markieren"}</button><button class="danger" data-menu-action="delete">Löschen</button>`;
  row.append(menu);
  menu.addEventListener("click", (event) => {
    const action = event.target.closest("[data-menu-action]")?.dataset.menuAction;
    if (!action) return;
    if (action === "edit") openDialog(todo);
    if (action === "complete" || action === "restore") {
      todo.completed = !todo.completed;
      persist();
      showToast(todo.completed ? "Aufgabe abgehakt." : "Aufgabe wieder geöffnet.");
    }
    if (action === "delete" && window.confirm(`„${todo.title}“ wirklich löschen?`)) {
      state.todos = state.todos.filter((item) => item.id !== todo.id);
      persist();
      showToast("Aufgabe gelöscht.");
    }
    closeMenus();
  });
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const title = input.value.trim();
  if (!title) { input.focus(); return; }
  const group = $("[name=" + '"priority"]:checked', form).value;
  const existing = state.todos.find((todo) => todo.id === state.editing);
  if (existing) { existing.title = title; existing.group = group; showToast("Änderungen gespeichert."); }
  else { state.todos.push({ id: crypto.randomUUID(), title, group, completed: false }); showToast("Aufgabe notiert."); }
  dialog.close();
  persist();
});

$("#sidebar-add").addEventListener("click", () => openDialog());
$("#quick-add").addEventListener("click", () => openDialog());
$("#empty-add").addEventListener("click", () => openDialog());
$("#sort-button").addEventListener("click", () => { state.reverse = !state.reverse; render(); showToast(state.reverse ? "Gruppen umgekehrt sortiert." : "Wichtigste Gruppe zuerst."); });
$("#search").addEventListener("input", (event) => { state.query = event.target.value; render(); });
$("#mobile-menu").addEventListener("click", () => $("#sidebar").classList.toggle("open"));

document.addEventListener("click", (event) => {
  const nav = event.target.closest("[data-view]");
  if (nav) {
    setView(nav.dataset.view);
    $("#sidebar").classList.remove("open");
  }
  const group = event.target.closest("[data-open-group]");
  if (group) setView(group.dataset.openGroup);
  const row = event.target.closest(".task-row");
  if (row && event.target.closest('[data-action="menu"]')) {
    const todo = state.todos.find((item) => item.id === row.dataset.id);
    if (todo) toggleMenu(row, todo);
  } else if (row && event.target.closest('[data-action="complete"]')) {
    const todo = state.todos.find((item) => item.id === row.dataset.id);
    if (todo) { todo.completed = !todo.completed; persist(); showToast(todo.completed ? "Aufgabe abgehakt." : "Aufgabe wieder geöffnet."); }
  } else if (!event.target.closest(".task-menu")) closeMenus();
  if (row && event.target.closest(".task-title") && event.detail === 2) {
    const todo = state.todos.find((item) => item.id === row.dataset.id);
    if (todo && !todo.completed) openDialog(todo);
  }
  if (event.target.closest("#install-button") && state.installPrompt) {
    state.installPrompt.prompt();
    state.installPrompt.userChoice.finally(() => { state.installPrompt = null; $("#install-button").hidden = true; });
  }
});

document.addEventListener("change", (event) => {
  if (!event.target.matches(".row-group-select")) return;
  const row = event.target.closest(".task-row");
  const todo = state.todos.find((item) => item.id === row?.dataset.id);
  if (todo) { todo.group = event.target.value; persist(); showToast("Gruppe geändert."); }
  event.stopPropagation();
});

document.addEventListener("change", (event) => {
  if (event.target.name !== "priority") return;
  $$(".priority-option").forEach((option) => option.classList.toggle("selected", option.contains(event.target)));
});

document.addEventListener("keydown", (event) => {
  const typing = ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName) || document.activeElement?.isContentEditable;
  if ((event.key.toLowerCase() === "n" && !typing && !dialog.open) || ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "n")) {
    event.preventDefault(); openDialog();
  }
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
    event.preventDefault(); $("#search").focus(); $("#search").select();
  }
  if (event.key === "Escape") closeMenus();
});

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  state.installPrompt = event;
  $("#install-button").hidden = false;
});

try { state.todos = await todoRepository.list(); }
catch { showToast("JSON-Datei nicht erreichbar. Starte Klar erneut mit npm start."); }
render();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/service-worker.js").catch(() => {});
