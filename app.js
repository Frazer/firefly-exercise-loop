"use strict";
{
/* Everything lives in this browser, under one localStorage key:
   exercises [{id,name,text,url,pics,order,updated,example}]  pics: https picture links
   state     {nextId,nextOrder,done,lastAt,rewards,prev}
   log       [{id,name,at,bonus}]  oldest first
   settings  {rewardText,gapMin,to} */
const KEY = "exercise-loop-v1", MAXLOG = 5000, MAXLINK = 8000, MAXPICS = 6, GAP = 360; // GAP: minutes a session stays open with no Done
const BONUS = "A new firefly has joined your jar.";
const $ = i => document.getElementById(i), show = (e, on) => { $(e).hidden = !on };
const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => (b % 36).toString(36)).join("");
const EMPTY = () => ({ exercises: [], state: {}, log: [], settings: { rewardText: "", gapMin: GAP, to: "" } });

let data = load(), list = [], view = "play", cool = false, editing = null, confirming = null, plan = null;

/* storage */
function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY)), e = EMPTY();
    if (!d) return e;
    return { exercises: d.exercises || [], state: d.state || {}, log: d.log || [], settings: { ...e.settings, ...d.settings } };
  } catch { return EMPTY() }
}
function save(next) {
  try { localStorage.setItem(KEY, JSON.stringify(next)); data = next; say(""); return true }
  catch { say("That didn't save. This browser is blocking storage or is full."); return false }
}
function say(t) { $("note").textContent = t; show("note", !!t) }
const sort = l => [...l].sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1));

/* where we are up to */
const alive = () => data.state.lastAt && Date.now() - data.state.lastAt < data.settings.gapMin * 60000;
const doneNow = () => alive() ? (data.state.done || []).filter(id => list.some(x => x.id === id)) : [];
const at = () => {
  const s = data.state; let i = list.findIndex(x => x.id === s.nextId);
  if (i < 0 && s.nextOrder != null) i = list.findIndex(x => x.order >= s.nextOrder);
  return i < 0 ? 0 : i;
};
const core = () => { const s = data.state; return { nextId: s.nextId ?? null, nextOrder: s.nextOrder ?? null, done: s.done || [], lastAt: s.lastAt || 0, rewards: s.rewards || 0 } };

function tick() {
  if (cool || !list.length) return;
  const i = at(), c = list[i], n = list[(i + 1) % list.length], old = core(), now = Date.now();
  const done = [...new Set([...doneNow(), c.id])], full = list.every(x => done.includes(x.id));
  const state = { nextId: n.id, nextOrder: n.order, done: full ? [] : done, lastAt: now, rewards: old.rewards + (full ? 1 : 0), prev: old };
  const log = [...data.log, { id: c.id, name: c.name, at: now, ...(full && { bonus: true }) }].slice(-MAXLOG);
  if (!save({ ...data, state, log })) return;
  if (full) view = "reward";
  cool = true; draw(); scrollTo(0, 0);
  setTimeout(() => { cool = false; draw() }, 900); // a double tap must not tick the next one
}
function undo() {
  if (!data.state.prev) return;
  save({ ...data, state: { ...data.state.prev, prev: null }, log: data.log.slice(0, -1) }); draw();
}
const pointAt = x => ({ ...core(), nextId: x.id, nextOrder: x.order, prev: null });

/* drawing */
const bug = (x, y, r, lit, cls = "") => `<g class="${cls}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})">${cls === "now" ? `<circle class="ring" r="${r * 2.1}" fill="none" stroke="#ff7657" stroke-width="4"/>` : ""}${lit ? `<circle r="${r * 2.6}" fill="url(#lit)"/>` : ""}<ellipse cx="${-r * .55}" cy="${-r * .7}" rx="${r * .75}" ry="${r * .42}" transform="rotate(35 ${-r * .55} ${-r * .7})" fill="#d9f2ec" opacity=".85"/><ellipse cx="${r * .55}" cy="${-r * .7}" rx="${r * .75}" ry="${r * .42}" transform="rotate(-35 ${r * .55} ${-r * .7})" fill="#d9f2ec" opacity=".85"/><ellipse rx="${r * .5}" ry="${r * .95}" fill="#072529"/><ellipse cy="${r * .5}" rx="${r * .46}" ry="${r * .55}" fill="${lit ? "#fbffc4" : "#4a7f79"}"/></g>`;
function drawPlay() {
  const n = list.length, w = data.state.rewards || 0;
  show("card", n); show("empty", !n); show("under", n); show("first", !n);
  $("bugs").innerHTML = ""; $("count").textContent = ""; $("countsub").textContent = "";
  show("jarline", w > 0); $("jarline").textContent = w === 1 ? "1 firefly in the bonus jar" : w + " fireflies in the bonus jar";
  if (!n) { $("emptyh").textContent = "No exercises yet"; $("emptyp").textContent = "Put in the first one, or open the link in an email of exercises."; return }
  const i = at(), c = list[i], d = doneNow(), r = n > 24 ? 5 : n > 14 ? 7 : n > 9 ? 9 : 11;
  const pos = k => { const a = -Math.PI / 2 + k * 2 * Math.PI / n; return [200 + 160 * Math.cos(a), 106 + 72 * Math.sin(a)] };
  $("bugs").innerHTML = list.map((x, k) => k === i ? "" : bug(...pos(k), r, d.includes(x.id))).join("") + bug(...pos(i), r * 1.35, d.includes(c.id), "now");
  $("count").textContent = d.length + " of " + n; $("countsub").textContent = "done this session";
  $("scene").setAttribute("aria-label", `${d.length} of ${n} exercises done this session. Now on number ${i + 1}.`);
  if ($("name").textContent !== c.name) $("name").textContent = c.name;
  $("text").textContent = c.text; show("text", !!c.text); show("extag", !!c.example);
  const ps = (c.pics || []).filter(u => /^https:\/\//.test(u)), key = c.id + " " + ps.join(" ");
  if ($("pics").dataset.k !== key) { // only when they change, so a redraw doesn't reload them
    $("pics").dataset.k = key;
    $("pics").replaceChildren(...ps.map((u, k) => { const i = el("img"); i.alt = `${c.name}, picture ${k + 1} of ${ps.length}`; i.onerror = () => { i.hidden = true }; i.src = u; return i }));
  }
  show("pics", ps.length);
  const v = /^https:\/\//.test(c.url) ? c.url : ""; show("video", !!v);
  if (v) $("video").href = v; else $("video").removeAttribute("href");
  $("done").disabled = cool;
  $("next").textContent = list[(i + 1) % n].name; $("next").parentNode.hidden = n < 2;
  show("undo", !!data.state.prev && alive());
}
function drawReward() {
  const w = Math.max(1, data.state.rewards || 1), m = Math.min(w, 24);
  $("jar").innerHTML = Array.from({ length: m }, (_, k) => `<g class="fly" style="animation-delay:${-k * .7}s">${bug(88 + ((k * 67 + 62) % 124), 250 - ((k * 41 + 100) % 130), m > 10 ? 8 : 12, true)}</g>`).join("");
  $("rewardtext").textContent = (data.settings.rewardText || BONUS) + "\n" + (w === 1 ? "That's your first one." : `That's ${w} in the jar.`);
}
function el(tag, text, cls) { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e }
function drawHistory() {
  const days = new Map();
  for (const e of [...data.log].reverse()) {
    const k = new Date(e.at).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
    if (!days.has(k)) days.set(k, []); days.get(k).push(e);
  }
  const n = data.log.length;
  $("histsum").textContent = n ? `${n} done over ${days.size} ${days.size === 1 ? "day" : "days"}. Kept in this browser only.` : "Nothing done yet. Each Done shows up here.";
  $("days").replaceChildren(...[...days].flatMap(([k, es]) => {
    const ol = el("ol");
    ol.append(...es.map(e => { const li = el("li"); li.append(el("strong", e.name + (e.bonus ? " (bonus)" : "")), el("span", new Date(e.at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }))); return li }));
    return [el("h3", k), ol];
  }));
}
function btn(t, f, label, dis) { const b = el("button", t); b.type = "button"; b.onclick = f; b.disabled = !!dis; if (label) b.setAttribute("aria-label", label); return b }
function drawManage() {
  const i = at();
  $("list").replaceChildren(...list.map((x, k) => {
    const li = el("li"), r = el("div", null, "row");
    if (confirming === x.id) r.append(btn("Delete it", () => remove(x)), btn("Keep it", () => { confirming = null; draw() }));
    else {
      r.append(btn("Up", () => swap(k, k - 1), "Move " + x.name + " up", !k), btn("Down", () => swap(k, k + 1), "Move " + x.name + " down", k === list.length - 1), btn("Edit", () => edit(x), "Edit " + x.name), btn("Delete", () => { confirming = x.id; draw() }, "Delete " + x.name));
      if (k !== i) r.append(btn("Start here", () => { save({ ...data, state: pointAt(x) }); draw() }, "Start from " + x.name));
    }
    li.append(el("strong", (k + 1) + ". " + x.name), el("p", [k === i && "Up now", x.example && "Example", x.text && "Instructions", x.url && "Video link", x.pics?.length && plural(x.pics.length, "picture", "pictures")].filter(Boolean).join(", ") || "Name only"), r);
    return li;
  }));
  show("addex", !list.length); show("delex", list.some(x => x.example)); show("sendform", list.length > 0);
  drawMail();
}
function draw() {
  list = sort(data.exercises);
  for (const v of ["play", "reward", "history", "manage"]) show(v, view === v);
  $("toggle").textContent = view === "manage" ? "Exercises" : "Admin";
  $("histbtn").textContent = view === "history" ? "Exercises" : "History";
  ({ play: drawPlay, reward: drawReward, history: drawHistory, manage: drawManage })[view]();
}
function go(v) { view = v; confirming = null; if (v === "manage") fillSettings(); draw(); scrollTo(0, 0) }

/* admin */
function edit(x) {
  editing = x ? x.id : null; $("fname").value = x ? x.name : ""; $("ftext").value = x ? x.text : ""; $("furl").value = x ? x.url : ""; $("fpics").value = x ? (x.pics || []).join("\n") : "";
  $("formh").textContent = x ? "Edit exercise" : "Add an exercise"; $("fsave").textContent = x ? "Save changes" : "Add exercise"; show("fcancel", !!x); show("ferr", false);
  if (x) { $("exform").scrollIntoView({ block: "start" }); $("fname").focus() }
}
function link(t) {
  t = String(t).trim(); if (!t) return "";
  if (!/^[a-z][a-z0-9+.-]*:/i.test(t)) t = "https://" + t;
  t = t.replace(/^http:/i, "https:");
  try { const u = new URL(t); if (u.protocol === "https:" && u.hostname.includes(".")) return u.href } catch { }
  return null;
}
const pix = l => [...new Set(l.map(t => link(String(t).slice(0, 1000))))]; // null marks a link that isn't https
const lastOrder = l => l.reduce((m, x) => Math.max(m, x.order), 0);
function saveEx(e) {
  e.preventDefault();
  const name = $("fname").value.trim(), text = $("ftext").value.trim(), url = link($("furl").value), pics = pix($("fpics").value.split(/\s+/).filter(Boolean));
  const bad = !name ? "Give the exercise a name." : url === null ? "That link doesn't look right. Paste the whole address, like https://www.youtube.com/…"
    : pics.includes(null) ? "A picture link doesn't look right. Paste each whole address on its own line." : pics.length > MAXPICS ? `That's too many pictures. Keep it to ${MAXPICS}.` : "";
  $("ferr").textContent = bad; show("ferr", !!bad); if (bad) return;
  const was = editing && data.exercises.find(x => x.id === editing), updated = Date.now();
  const exercises = was ? data.exercises.map(x => x === was ? { ...x, name, text, url, pics, updated, example: false } : x)
    : [...data.exercises, { id: uid(), name, text, url, pics, updated, example: false, order: lastOrder(data.exercises) + 1 }];
  if (save({ ...data, exercises })) { edit(null); if (!was) $("fname").focus() }
  draw();
}
function swap(a, b) {
  const x = list[a], y = list[b];
  save({ ...data, exercises: data.exercises.map(e => e.id === x.id ? { ...e, order: y.order } : e.id === y.id ? { ...e, order: x.order } : e) }); draw();
}
function remove(x) {
  confirming = null;
  const state = list.length > 1 && list[at()].id === x.id ? pointAt(list[(at() + 1) % list.length]) : data.state;
  if (save({ ...data, state, exercises: data.exercises.filter(e => e.id !== x.id) }) && editing === x.id) edit(null);
  draw();
}
function addExamples() {
  const ex = [["Clap five times", "This is only here to show how the app works.", ""], ["Wave to someone", "An exercise can have instructions, a video link or both.", ""], ["Watch a video", "The button opens the video. Come back here and press Done.", "https://www.youtube.com/"]];
  save({ ...data, exercises: ex.map(([name, text, url], k) => ({ id: uid(), name, text, url, order: k + 1, updated: Date.now(), example: true })) }); draw();
}
function fillSettings() { $("sreward").value = data.settings.rewardText; $("sreward").placeholder = BONUS; $("sgap").value = String(data.settings.gapMin); $("to").value = data.settings.to }
function saveSet(e) {
  e.preventDefault();
  if (save({ ...data, settings: { ...data.settings, rewardText: $("sreward").value.trim(), gapMin: +$("sgap").value || GAP } })) { $("ssaved").textContent = "Saved"; setTimeout(() => $("ssaved").textContent = "", 3000) }
  draw();
}

/* sending: the whole list travels inside the link, after the #, so no server ever sees it */
const outgoing = () => list.filter(x => !x.example).map(({ id, name, text, url, pics, updated }) => ({ id, name, text, url, ...(pics?.length && { pics }), updated }));
const b64 = u8 => { let s = ""; for (const b of u8) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") };
const unb64 = t => Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
async function pump(u8, stream, max) {
  const out = [], w = stream.writable.getWriter(), r = stream.readable.getReader(); let n = 0;
  w.write(u8).catch(() => { }); w.close().catch(() => { });
  for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; if (n > max) { r.cancel().catch(() => { }); throw Error("too big") } out.push(value) }
  const all = new Uint8Array(n); let p = 0; for (const c of out) { all.set(c, p); p += c.length } return all;
}
async function pack(items) {
  const raw = new TextEncoder().encode(JSON.stringify({ v: 1, exercises: items }));
  try { return "z" + b64(await pump(raw, new CompressionStream("deflate-raw"), 5e6)) } catch { return "j" + b64(raw) }
}
async function unpack(code) {
  const raw = unb64(code.slice(1));
  return JSON.parse(new TextDecoder().decode(code[0] === "z" ? await pump(raw, new DecompressionStream("deflate-raw"), 2e6) : raw));
}
let mailRun = 0;
async function drawMail() {
  const run = ++mailRun, items = outgoing(); $("mail").removeAttribute("href");
  const code = await pack(items); if (run !== mailRun) return;
  const web = location.protocol === "https:", // a localhost link would open nowhere else
     url = (web ? location.origin + location.pathname : "exercises") + "#import=" + code;
  const body = `Here are the exercises:\n\n${items.map((x, k) => `${k + 1}. ${x.name}`).join("\n")}\n\n${web ? "Open this link to import them:" : "Paste this whole email into Admin, Import exercises:"}\n${url}\n`;
  const to = $("to").value.trim(), href = "mailto:" + encodeURIComponent(to).replace(/%40/g, "@") + "?subject=" + encodeURIComponent("Exercises") + "&body=" + encodeURIComponent(body);
  const bad = !items.length ? "Only examples are in the list, and those aren't sent." : href.length > MAXLINK ? "This list is too long for an email link. Save it as a file and attach that instead." : "";
  $("senderr").textContent = bad; show("senderr", !!bad); show("mail", !bad); $("mail").href = href; $("savefile").disabled = !items.length;
}
function saveFile() {
  const a = el("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({ v: 1, exercises: outgoing() }, null, 2)], { type: "application/json" }));
  a.download = "exercises.json"; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

/* importing: compare, show, and only then change anything */
function clean(d) {
  if (!d || !Array.isArray(d.exercises)) throw Error("shape");
  const seen = new Set(), now = Date.now();
  return d.exercises.slice(0, 500).filter(x => x && typeof x.name === "string" && x.name.trim()).map(x => {
    let id = /^[\w-]{1,40}$/.test(x.id) && !seen.has(x.id) ? x.id : uid(); seen.add(id);
    return { id, name: x.name.trim().slice(0, 120), text: String(x.text || "").trim().slice(0, 4000), url: link(String(x.url || "").slice(0, 1000)) || "", pics: pix(Array.isArray(x.pics) ? x.pics : []).filter(Boolean).slice(0, MAXPICS), updated: Math.min(+x.updated || 0, now) };
  });
}
const same = (a, b) => a.name === b.name && a.text === b.text && a.url === b.url && String(a.pics || []) === String(b.pics || []);
const norm = t => t.toLowerCase().replace(/\s+/g, " ").trim();
function compare(incoming) {
  const mine = data.exercises.filter(x => !x.example), used = new Set(), pairs = new Map();
  for (const x of incoming) { const m = mine.find(y => y.id === x.id); if (m) { pairs.set(x, m); used.add(m.id) } }
  for (const x of incoming) if (!pairs.has(x)) { const m = mine.find(y => !used.has(y.id) && norm(y.name) === norm(x.name)); if (m) { pairs.set(x, m); used.add(m.id) } }
  const p = { add: [], diff: [], same: [], only: mine.filter(y => !used.has(y.id)).length };
  for (const x of incoming) { const m = pairs.get(x); if (!m) p.add.push(x); else (same(x, m) ? p.same : p.diff).push({ mine: m, theirs: x }) }
  return p;
}
const plural = (n, a, b) => n + " " + (n === 1 ? a : b);
function offer(d) {
  plan = compare(clean(d)); const { add, diff, same: eq, only } = plan;
  if (!add.length && !diff.length && !eq.length) { plan = null; throw Error("none") }
  const hosts = [...new Set([...add, ...diff.map(p => p.theirs)].flatMap(x => x.pics).map(u => new URL(u).hostname))]; // pictures come from other sites, so say which
  $("mergeh").textContent = add.length || diff.length ? "Here's what is different" : "Everything already matches";
  $("mergesum").textContent = [plural(add.length, "new exercise", "new exercises") + (add.length ? ": " + add.map(x => x.name).join(", ") : ""), plural(diff.length, "changed", "changed"), plural(eq.length, "the same", "the same"), only ? plural(only, "only on this device, which stays", "only on this device, which stay") : "", hosts.length ? "Pictures load from " + hosts.join(", ") : ""].filter(Boolean).join(". ") + ".";
  $("diffs").replaceChildren(...diff.map((p, k) => {
    const f = el("fieldset"), newer = p.theirs.updated >= p.mine.updated;
    f.append(el("legend", p.mine.name));
    const opt = (v, x, title, on) => { const l = el("label"), i = el("input"), s = el("span"); i.type = "radio"; i.name = "d" + k; i.value = v; i.checked = on; s.append(el("b", title), "\n" + [x.name !== (v === "mine" ? p.theirs : p.mine).name && x.name, x.text || "No instructions", x.url || "No video link", x.pics?.length ? plural(x.pics.length, "picture", "pictures") : "No pictures"].filter(Boolean).join("\n")); l.append(i, s); return l };
    f.append(opt("theirs", p.theirs, "Use the imported one" + (newer ? " (newer)" : ""), newer), opt("mine", p.mine, "Keep this device's" + (newer ? "" : " (newer)"), !newer));
    return f;
  }));
  show("apply", add.length || diff.length); $("mergecancel").textContent = add.length || diff.length ? "Cancel" : "Close";
  view = "manage"; fillSettings(); show("merge", true); show("imperr", false); draw();
  $("merge").scrollIntoView({ block: "start" }); $("mergeh").focus({ preventScroll: true });
}
function applyMerge(e) {
  e.preventDefault(); if (!plan) return;
  const swapTo = new Map(), take = new Map(), ids = new Set(data.exercises.map(x => x.id));
  // an exercise typed in on two devices has two ids: both settle on the smaller one
  for (const p of [...plan.diff, ...plan.same]) if (p.theirs.id < p.mine.id && !ids.has(p.theirs.id)) swapTo.set(p.mine.id, p.theirs.id);
  plan.diff.forEach((p, k) => { if ($("diffs").querySelector(`input[name=d${k}]:checked`).value === "theirs") take.set(p.mine.id, p.theirs); else take.set(p.mine.id, { ...p.mine, updated: Date.now() }) });
  const id = i => swapTo.get(i) ?? i, fixState = s => s && { ...s, nextId: id(s.nextId), done: (s.done || []).map(id), ...(s.prev && { prev: fixState(s.prev) }) };
  let order = lastOrder(data.exercises);
  const exercises = data.exercises.map(x => { const t = take.get(x.id); return { ...x, ...(t && { name: t.name, text: t.text, url: t.url, pics: t.pics || [], updated: t.updated }), id: id(x.id) } })
    .concat(plan.add.map(x => ({ ...x, order: ++order, example: false })));
  const n = plan.add.length, c = [...plan.diff.keys()].filter(k => take.get(plan.diff[k].mine.id) === plan.diff[k].theirs).length;
  if (!save({ ...data, exercises, state: fixState(data.state), log: data.log.map(x => ({ ...x, id: id(x.id) })) })) return;
  plan = null; edit(null); show("merge", false); $("paste").value = ""; draw();
  say(`Imported: ${n} added, ${c} updated.`); scrollTo(0, 0);
}
const NOTIMP = "I couldn't find exercises in that. Paste the whole email, including the long link at the end.";
async function readText(t) {
  try {
    const m = /#import=([zj][\w-]+)/.exec(t);
    if (t.length > 3e6) throw Error("too big");
    offer(m ? await unpack(m[1]) : JSON.parse(t));
  } catch { view = "manage"; fillSettings(); draw(); show("merge", false); plan = null; $("imperr").textContent = NOTIMP; show("imperr", true); $("impform").scrollIntoView({ block: "center" }) }
}
function fromLink() {
  if (!location.hash.startsWith("#import=")) return;
  const h = location.hash; history.replaceState(null, "", location.pathname + location.search); readText(h);
}

$("done").onclick = tick; $("undo").onclick = undo; $("again").onclick = () => go("play");
$("toggle").onclick = () => go(view === "manage" ? "play" : "manage");
$("histbtn").onclick = () => go(view === "history" ? "play" : "history");
$("first").onclick = () => { go("manage"); $("fname").focus() };
$("exform").onsubmit = saveEx; $("fcancel").onclick = () => edit(null);
$("setform").onsubmit = saveSet; $("addex").onclick = addExamples;
$("delex").onclick = () => { save({ ...data, exercises: data.exercises.filter(x => !x.example) }); draw() };
$("sendform").onsubmit = e => e.preventDefault();
$("to").onchange = () => { save({ ...data, settings: { ...data.settings, to: $("to").value.trim() } }); drawMail() };
$("savefile").onclick = saveFile;
$("impform").onsubmit = e => { e.preventDefault(); readText($("paste").value) };
$("file").onchange = async () => { const f = $("file").files[0]; $("file").value = ""; if (f) readText(await f.text()) };
$("merge").onsubmit = applyMerge; $("mergecancel").onclick = () => { plan = null; show("merge", false) };
addEventListener("hashchange", fromLink);
addEventListener("storage", e => { if (e.key === KEY) { data = load(); draw() } });
document.addEventListener("visibilitychange", () => { if (!document.hidden) draw() });
setInterval(() => { if (view === "play") draw() }, 60000);
draw(); fromLink();
navigator.storage?.persist?.().catch(() => { });
if (location.protocol === "https:") navigator.serviceWorker?.register("sw.js").catch(() => { });
}
