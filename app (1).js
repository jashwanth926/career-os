"use strict";

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
let KEY = "margadarshi.v1";
const fresh = () => ({ profile: null, directions: [], goal: null, roadmap: null, projects: [], tasks: [], week: 1, lastReplan: null, applications: [], history: [] });

let S = fresh();
let opps = [];
let tab = "profile";

function load() { try { return { ...fresh(), ...JSON.parse(localStorage.getItem(KEY)) }; } catch { return fresh(); } }
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* storage full or blocked */ } }

let toastTimer;
function toast(msg) {
  const t = $("#toast"); t.textContent = msg; t.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 4000);
}

function confirmAction(title, text) {
  $("#confirm-title").textContent = title; $("#confirm-text").textContent = text;
  const d = $("#confirm"); d.showModal();
  return new Promise((ok) => d.addEventListener("close", () => ok(d.returnValue === "yes"), { once: true }));
}

async function api(task, payload) {
  const r = await fetch("/api/agent", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ task, payload }) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || "Something went wrong. Try again.");
  return data;
}

async function busy(btn, label, fn) {
  const old = btn.textContent; btn.disabled = true; btn.textContent = label;
  try { await fn(); } catch (e) { toast(e.message); } finally { btn.disabled = false; btn.textContent = old; }
}

const list = (a) => (a || []).map((x) => `<li>${esc(x)}</li>`).join("");
const empty = (msg) => `<div class="empty">${msg}</div>`;
const csv = (s) => String(s || "").split(",").map((x) => x.trim()).filter(Boolean);

/* ---------- Profile and directions ---------- */
function renderProfile() {
  const p = S.profile || {};
  const dirs = S.directions.map((d, i) => `
    <article class="card">
      <h3>${esc(d.title)}</h3><p>${esc(d.why)}</p>
      <div class="grid"><div><strong>Good</strong><ul class="plain">${list(d.pros)}</ul></div>
      <div><strong>Watch out</strong><ul class="plain">${list(d.cons)}</ul></div></div>
      <div class="row"><button class="primary" data-act="choose" data-i="${i}">${S.goal === d.title ? "Current goal" : "Choose this path"}</button></div>
    </article>`).join("");
  $("#tab-profile").innerHTML = `
    <form id="pf" class="card">
      <h2>About you</h2>
      <label for="name">Name</label><input id="name" required maxlength="60" value="${esc(p.name)}">
      <div class="grid">
        <div><label for="year">Year of study</label>
          <select id="year">${[1, 2, 3, 4].map((y) => `<option value="${y}" ${p.year == y ? "selected" : ""}>Year ${y}</option>`).join("")}</select></div>
        <div><label for="branch">Branch or stream</label><input id="branch" required maxlength="60" placeholder="B.Tech CSE" value="${esc(p.branch)}"></div>
        <div><label for="hours">Hours per week</label><input id="hours" type="number" min="1" max="60" value="${esc(p.hours_per_week || 8)}"></div>
      </div>
      <label for="skills">Skills you have</label><input id="skills" maxlength="200" placeholder="python, html, git" value="${esc((p.skills || []).join(", "))}">
      <p class="hint">Separate with commas. Leave empty if you're starting from zero.</p>
      <label for="interests">What interests you?</label><input id="interests" maxlength="200" placeholder="AI, building apps, design" value="${esc((p.interests || []).join(", "))}">
      <label for="story">Anything else I should know?</label><textarea id="story" maxlength="500" placeholder="No projects yet, no mentor, weak in maths...">${esc(p.story)}</textarea>
      <div class="row"><button class="primary" type="submit">Suggest career paths</button></div>
    </form>
    ${S.directions.length ? `<h2>Paths that fit you</h2>${dirs}` : empty("Fill in your profile and I'll suggest three paths with honest pros and cons.")}
    <div class="row"><button class="ghost" data-act="reset">Start over</button></div>`;
}

$("#tab-profile").addEventListener("submit", (e) => {
  e.preventDefault();
  S.profile = {
    name: $("#name").value.trim(), year: Number($("#year").value), branch: $("#branch").value.trim(),
    hours_per_week: Number($("#hours").value) || 8, skills: csv($("#skills").value), interests: csv($("#interests").value), story: $("#story").value.trim(),
  };
  save();
  busy($("#pf button"), "Thinking...", async () => {
    S.directions = (await api("directions", S.profile)).directions || [];
    save(); renderProfile();
  });
});

async function choosePath(i) {
  const d = S.directions[i]; if (!d) return;
  if (S.goal && S.goal !== d.title && !(await confirmAction("Change your goal?", `Switch from "${S.goal}" to "${d.title}"? Your roadmap and plan will be rebuilt.`))) return;
  const btn = document.querySelector(`[data-act=choose][data-i="${i}"]`);
  await busy(btn, "Building your plan...", async () => {
    const payload = { profile: S.profile, goal: d.title };
    const [rm, pr] = await Promise.all([api("roadmap", payload), api("projects", payload)]);
    S.goal = d.title; S.roadmap = rm; S.projects = pr.projects || []; S.week = 1; S.history = []; S.lastReplan = null;
    const w = rm.weeks?.[0];
    S.tasks = (w?.tasks || []).slice(0, 5).map((t) => ({ task: t, reason: `Week 1 focus: ${w.focus}`, done: false }));
    save(); renderAll(); setTab("roadmap");
  });
}

/* ---------- Roadmap and projects ---------- */
function renderRoadmap() {
  const r = S.roadmap;
  if (!r) return ($("#tab-roadmap").innerHTML = empty("Choose a career path on the Profile tab to get your 12-week roadmap."));
  $("#tab-roadmap").innerHTML = `
    <h2>12 weeks to ${esc(S.goal)}</h2>
    <div class="trail">${(r.weeks || []).map((w) => `
      <div class="stop ${w.week < S.week ? "done" : w.week === S.week ? "now" : ""}">
        <h3>Week ${esc(w.week)}: ${esc(w.focus)}</h3><ul class="plain">${list(w.tasks)}</ul>
        <p class="hint">Milestone: ${esc(w.milestone)}</p></div>`).join("")}</div>
    ${r.alternative ? `<div class="note"><strong>Alternative path:</strong> ${esc(r.alternative.title)}. ${esc(r.alternative.why)}</div>` : ""}`;
}

function renderProjects() {
  $("#tab-projects").innerHTML = S.projects.length
    ? `<h2>Projects to build</h2>${S.projects.map((p) => `
      <article class="card"><h3>${esc(p.title)}</h3><p>${esc(p.summary)}</p>
      <div>${(p.skills || []).map((s) => `<span class="tag">${esc(s)}</span>`).join("")}</div>
      <ul class="plain">${list(p.weekly_tasks)}</ul></article>`).join("")}`
    : empty("Projects matched to your skill gaps appear after you choose a path.");
}

/* ---------- Opportunities (explainable scoring in code) ---------- */
function score(o) {
  const have = [...(S.profile?.skills || []), ...(S.profile?.interests || [])].map((x) => x.toLowerCase());
  const hit = (tag) => have.some((h) => h.length > 1 && (h.includes(tag) || tag.includes(h)));
  const matched = o.tags.filter(hit), missing = o.tags.filter((t) => !hit(t));
  const year = S.profile?.year || 1, eligible = year >= o.minYear && year <= o.maxYear;
  return { ...o, matched, missing, eligible, pct: Math.round((matched.length / o.tags.length) * 100) };
}

function renderOpps() {
  if (!S.profile) return ($("#tab-opps").innerHTML = empty("Save your profile first so I can match opportunities to your skills."));
  const rows = opps.map(score).sort((a, b) => b.eligible - a.eligible || b.pct - a.pct);
  $("#tab-opps").innerHTML = `<h2>Opportunities for you</h2>
    <p class="hint">Sample list for the demo. Always confirm dates and eligibility on the official site.</p>
    ${rows.map((o) => {
      const applied = S.applications.some((a) => a.id === o.id);
      return `<article class="card"><div class="row" style="margin:0;justify-content:space-between"><h3>${esc(o.title)}</h3><span class="score">${o.pct}%</span></div>
        <p>${esc(o.type)} by ${esc(o.org)}. ${esc(o.timing)}.</p>
        <p>${o.eligible ? "" : "<strong>Not for your year.</strong> "}${esc(o.note)}</p>
        <div>${o.matched.map((t) => `<span class="tag">${esc(t)}</span>`).join("")}${o.missing.map((t) => `<span class="tag miss">missing: ${esc(t)}</span>`).join("")}</div>
        <div class="row"><button class="primary" data-act="apply" data-id="${esc(o.id)}" ${applied || !o.eligible ? "disabled" : ""}>${applied ? "Tracked" : "Apply"}</button>
        <a href="${esc(o.url)}" target="_blank" rel="noopener noreferrer"><button class="ghost" type="button">Official site</button></a></div></article>`;
    }).join("")}`;
}

async function apply(id) {
  const o = opps.find((x) => x.id === id); if (!o) return;
  if (!(await confirmAction(`Apply to ${o.title}?`, "I'll track it in your profile and open the official page. You complete the application there."))) return;
  S.applications.push({ id, title: o.title, date: new Date().toISOString().slice(0, 10) }); save();
  window.open(o.url, "_blank", "noopener,noreferrer"); renderOpps();
}

/* ---------- Weekly check-in and re-plan ---------- */
function renderWeek() {
  if (!S.tasks.length) return ($("#tab-week").innerHTML = empty("Your weekly plan starts once you choose a career path."));
  const last = S.history.at(-1);
  $("#tab-week").innerHTML = `
    <h2>Week ${S.week}</h2>
    ${S.lastReplan ? `<div class="note"><strong>What changed:</strong> ${esc(S.lastReplan.summary)}
      ${(S.lastReplan.dropped || []).length ? `<ul class="plain">${(S.lastReplan.dropped).map((d) => `<li>Dropped "${esc(d.task)}": ${esc(d.reason)}</li>`).join("")}</ul>` : ""}</div>` : ""}
    <form id="wk" class="card">
      ${S.tasks.map((t, i) => `<label class="task"><input type="checkbox" data-i="${i}" ${t.done ? "checked" : ""}>
        <span><strong>${esc(t.task)}</strong><br><span class="hint">${esc(t.reason)}</span></span></label>`).join("")}
      <label for="blockers">Anything that got in the way?</label>
      <textarea id="blockers" maxlength="400" placeholder="Exams, power cuts, got stuck on APIs..."></textarea>
      <div class="row"><button class="primary" type="submit">Check in and plan next week</button></div>
    </form>
    ${last ? `<p class="hint">Last week: ${last.done} of ${last.total} tasks done.</p>` : ""}`;
}

$("#tab-week").addEventListener("change", (e) => {
  if (e.target.matches("input[type=checkbox]")) { S.tasks[e.target.dataset.i].done = e.target.checked; save(); }
});

$("#tab-week").addEventListener("submit", (e) => {
  e.preventDefault();
  const btn = $("#wk button[type=submit]"), blockers = $("#blockers").value.trim();
  busy(btn, "Re-planning...", async () => {
    const done = S.tasks.filter((t) => t.done).length;
    const res = await api("replan", {
      profile: S.profile, goal: S.goal, week: S.week, hours_per_week: S.profile.hours_per_week,
      tasks: S.tasks.map((t) => ({ task: t.task, done: t.done })), blockers,
      next_roadmap_week: S.roadmap?.weeks?.[S.week] || null,
    });
    S.history.push({ week: S.week, done, total: S.tasks.length, blockers });
    S.week += 1; S.lastReplan = { summary: res.summary, dropped: res.dropped };
    S.tasks = (res.tasks || []).slice(0, 5).map((t) => ({ ...t, done: false }));
    save(); renderAll();
  });
});

/* ---------- Wiring ---------- */
function renderAll() { renderProfile(); renderRoadmap(); renderProjects(); renderOpps(); renderWeek(); }

function setTab(name) {
  tab = name;
  document.querySelectorAll("[data-tab]").forEach((b) => b.setAttribute("aria-selected", b.dataset.tab === name));
  document.querySelectorAll(".panel").forEach((p) => (p.hidden = p.id !== `tab-${name}`));
  window.scrollTo({ top: 0 });
}

document.addEventListener("click", async (e) => {
  const t = e.target.closest("[data-tab],[data-act]"); if (!t) return;
  if (t.dataset.tab) return setTab(t.dataset.tab);
  const { act, i, id } = t.dataset;
  if (act === "choose") choosePath(Number(i));
  if (act === "apply") apply(id);
  if (act === "logout") { await Auth.signOut(); location.replace("login.html"); }
  if (act === "reset" && (await confirmAction("Start over?", "This clears your profile, roadmap and progress from this browser."))) {
    S = fresh(); save(); renderAll(); setTab("profile");
  }
});

Auth.current().then((u) => {
  if (!u) return location.replace("login.html");
  KEY = "margadarshi.v1:" + u.uid; S = load();
  $("#who").textContent = u.name || u.email || "Guest";
  document.body.hidden = false;
  fetch("data/opportunities.json").then((r) => r.json()).then((d) => { opps = d; renderOpps(); }).catch(() => toast("Could not load opportunities."));
  renderAll();
});
