const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path");
const { JSDOM, VirtualConsole } = require("jsdom");
const root = path.join(__dirname, ".."), html = fs.readFileSync(path.join(root, "index.html"), "utf8"), code = fs.readFileSync(path.join(root, "app.js"), "utf8");
const KEY = "exercise-loop-v1", wait = ms => new Promise(r => setTimeout(r, ms));

// A device keeps its storage between openings; each opening is a fresh page.
class Device {
  constructor() { this.saved = null; this.shift = 0 }
  async open(hash = "") {
    const errors = [], vc = new VirtualConsole(), dev = this; vc.on("jsdomError", e => errors.push(e.message));
    const dom = new JSDOM(html, { url: "https://example.test/app/" + hash, runScripts: "outside-only", virtualConsole: vc }), w = dom.window;
    w.HTMLElement.prototype.scrollIntoView = () => { }; w.scrollTo = () => { };
    Object.assign(w, { CompressionStream, DecompressionStream, TextEncoder, TextDecoder, Uint8Array });
    if (this.saved) w.localStorage.setItem(KEY, this.saved);
    const now = w.Date.now.bind(w.Date); w.Date.now = () => now() + dev.shift;
    w.eval(code); await wait(60);
    const $ = i => w.document.getElementById(i);
    return {
      $, w, errors, get data() { return JSON.parse(w.localStorage.getItem(KEY)) },
      name: () => $("name").textContent, count: () => $("count").textContent,
      submit: async f => { $(f).dispatchEvent(new w.Event("submit", { cancelable: true })); await wait(60) },
      done: async () => { $("done").click(); await wait(920) },
      async add(n, t = "", u = "") { $("fname").value = n; $("ftext").value = t; $("furl").value = u; await this.submit("exform") },
      names: () => [...$("list").querySelectorAll("strong")].map(x => x.textContent),
      row(i, t) { return [...$("list").children[i].querySelectorAll("button")].find(b => b.textContent === t) },
      mailLink: () => decodeURIComponent(new URL($("mail").href).search.split("body=")[1]),
      close() { dev.saved = w.localStorage.getItem(KEY); assert.deepEqual(errors, []); setTimeout(() => w.close(), 300) },
    };
  }
}
async function filled(...items) { const d = new Device(), a = await d.open(); a.$("toggle").click(); for (const i of items) await a.add(...[].concat(i)); a.close(); return d }

test("resumes, wraps, restarts a session after a break and gives the bonus", async () => {
  const d = await filled("A", "B", "C"); let a = await d.open();
  assert.equal(a.name(), "A"); a.$("done").click(); a.$("done").click(); await wait(920);
  assert.equal(a.name(), "B"); a.close();
  a = await d.open(); assert.equal(a.name(), "B"); assert.equal(a.count(), "1 of 3");
  assert.equal(a.data.settings.gapMin, 360); a.$("toggle").click(); assert.equal(a.$("sgap").value, "360"); a.close();
  d.shift = 359 * 60000; a = await d.open(); assert.equal(a.count(), "1 of 3"); a.close(); // six hours is the default break
  d.shift = 361 * 60000; a = await d.open(); assert.equal(a.name(), "B"); assert.equal(a.count(), "0 of 3");
  await a.done(); await a.done(); assert.equal(a.name(), "A"); assert(a.$("reward").hidden);
  await a.done(); assert(!a.$("reward").hidden); a.$("again").click(); assert.equal(a.name(), "B"); assert.equal(a.data.state.rewards, 1);
  a.$("histbtn").click(); assert.equal(a.$("days").querySelectorAll("li").length, 4); assert.match(a.$("days").textContent, /bonus/); a.close();
});
test("undo steps back and takes the entry out of history", async () => {
  const d = await filled("A", "B"), a = await d.open(); await a.done(); a.$("undo").click();
  assert.equal(a.name(), "A"); assert.equal(a.data.log.length, 0); assert(a.$("undo").hidden); a.close();
});
test("admin checks links, edits, orders and deletes", async () => {
  const d = await filled(["A", "", "youtu.be/x"], "B", "C"), a = await d.open(); a.$("toggle").click();
  await a.add("Bad", "", "javascript:alert(1)"); assert(!a.$("ferr").hidden); assert.equal(a.names().length, 3);
  assert.equal(a.data.exercises[0].url, "https://youtu.be/x"); a.row(2, "Up").click(); assert.deepEqual(a.names(), ["1. A", "2. C", "3. B"]);
  a.row(0, "Delete").click(); a.row(0, "Delete it").click(); assert.deepEqual(a.names(), ["1. C", "2. B"]); a.$("toggle").click(); assert.equal(a.name(), "C"); a.close();
});
test("the emailed link fills an empty device, and nothing changes before Import", async () => {
  const d = await filled(["A", "do <b>this</b> ünï", "youtu.be/x"], "B"), a = await d.open(); a.$("to").value = "someone@example.com"; a.$("to").onchange(); a.$("toggle").click(); await wait(60);
  assert.match(a.$("mail").href, /^mailto:someone@example\.com\?subject=/); const body = a.mailLink(); a.close();
  const hash = /#import=\S+/.exec(body)[0], e = new Device(), b = await e.open(hash);
  assert.equal(b.w.location.hash, ""); assert(!b.$("merge").hidden); assert.equal(b.data, null);
  await b.submit("merge"); assert.deepEqual(b.data.exercises.map(x => [x.name, x.text, x.url]), [["A", "do <b>this</b> ünï", "https://youtu.be/x"], ["B", "", ""]]); b.close();
  const c = await e.open(hash); assert.match(c.$("mergeh").textContent, /already matches/); assert(c.$("apply").hidden); c.close();
});
test("importing merges: newer wins by default, the choice can be flipped, own items and place stay", async () => {
  const d = await filled(["A", "old"], "B", "C"), a = await d.open(); a.$("toggle").click(); await wait(60); const first = a.mailLink(); a.close();
  const e = new Device(), b = await e.open(); b.$("toggle").click(); b.$("paste").value = "Hi!\n> " + first; await b.submit("impform"); await b.submit("merge");
  await b.add("Mine only"); b.$("toggle").click(); await b.done(); assert.equal(b.name(), "B"); b.close();
  d.shift = 5000; const a2 = await d.open(); a2.$("toggle").click(); a2.row(0, "Edit").click(); await a2.add("A", "new"); a2.row(1, "Edit").click(); await a2.add("B", "theirs"); await a2.add("D"); const second = a2.mailLink(); a2.close();
  e.shift = 9000; const c = await e.open(); c.$("toggle").click(); c.row(1, "Edit").click(); await c.add("B", "mine, newer");
  c.$("paste").value = second; await c.submit("impform"); assert.match(c.$("mergesum").textContent, /1 new exercise: D\. 2 changed\. 1 the same\. 1 only on this device/);
  await c.submit("merge"); const t = Object.fromEntries(c.data.exercises.map(x => [x.name, x.text]));
  assert.deepEqual(t, { A: "new", B: "mine, newer", C: "", "Mine only": "", D: "" }); assert.equal(c.data.log.length, 1);
  c.$("paste").value = second; await c.submit("impform"); c.$("diffs").querySelector("input[value=theirs]").checked = true; await c.submit("merge");
  assert.equal(c.data.exercises.find(x => x.name === "B").text, "theirs"); c.$("toggle").click(); assert.equal(c.name(), "B"); c.close();
});
test("the same exercise typed on two devices is matched by name, and history follows", async () => {
  const d = await filled(["Tree", "one"]), e = await filled(["tree ", "two"]);
  const a = await d.open(); a.$("toggle").click(); await wait(60); const m = a.mailLink(), ida = a.data.exercises[0].id; a.close();
  const b = await e.open(); await b.done(); const idb = b.data.exercises[0].id; b.$("again").click(); b.$("toggle").click(); b.$("paste").value = m; await b.submit("impform"); await b.submit("merge");
  assert.equal(b.data.exercises.length, 1); const id = ida < idb ? ida : idb; assert.equal(b.data.exercises[0].id, id); assert.equal(b.data.log[0].id, id); assert.equal(b.data.state.nextId, id); b.close();
});
test("bad imports are refused, unsafe links dropped, examples not sent", async () => {
  const d = new Device(), a = await d.open(); a.$("toggle").click();
  for (const t of ["hello", "#import=zzzzz", "#import=j", "{}", '{"exercises":[]}', "null"]) { a.$("paste").value = t; await a.submit("impform"); assert(!a.$("imperr").hidden, t); assert(a.$("merge").hidden, t) }
  a.$("paste").value = JSON.stringify({ exercises: [{ id: "../x", name: "<img src=x onerror=1>", url: "javascript:1", updated: 9e15 }] }); await a.submit("impform"); await a.submit("merge");
  const x = a.data.exercises[0]; assert.equal(x.url, ""); assert.match(x.id, /^\w+$/); assert.equal(a.w.document.querySelectorAll("img").length, 0);
  a.row(0, "Delete").click(); a.row(0, "Delete it").click(); a.$("addex").click(); await wait(60); assert(a.$("mail").hidden); a.close();
});
test("a very long list points to the file instead of the email", async () => {
  const words = () => Array.from({ length: 400 }, () => Math.random().toString(36).slice(2, 9)).join(" ");
  const d = await filled(["A", words()], ["B", words()], ["C", words()], ["D", words()]), a = await d.open(); a.$("toggle").click(); await wait(80);
  assert(a.$("mail").hidden); assert(!a.$("senderr").hidden); assert(!a.$("savefile").disabled); a.close();
});
test("pictures: only https links are kept, they show on the card and travel with the list", async () => {
  const d = new Device(), a = await d.open(), want = ["https://pics.example/a.jpg", "https://pics.example/b.png"]; a.$("toggle").click();
  a.$("fpics").value = "javascript:alert(1)"; await a.add("Stretch"); assert(!a.$("ferr").hidden); assert.equal(a.names().length, 0);
  a.$("fpics").value = "https://pics.example/a.jpg\nhttp://pics.example/b.png"; await a.add("Stretch");
  assert.deepEqual(a.data.exercises[0].pics, want); assert.match(a.$("list").textContent, /2 pictures/);
  a.row(0, "Edit").click(); assert.equal(a.$("fpics").value, want.join("\n")); await a.add("Stretch", "hold"); assert.deepEqual(a.data.exercises[0].pics, want);
  a.$("toggle").click(); const imgs = [...a.$("pics").querySelectorAll("img")]; assert(!a.$("pics").hidden);
  assert.deepEqual(imgs.map(i => i.src), want); assert.equal(imgs[0].alt, "Stretch, picture 1 of 2");
  a.$("toggle").click(); await wait(60); const hash = /#import=\S+/.exec(a.mailLink())[0]; a.close();
  const e = new Device(), b = await e.open(hash); assert.match(b.$("mergesum").textContent, /Pictures load from pics\.example\./);
  await b.submit("merge"); assert.deepEqual(b.data.exercises[0].pics, want);
  b.$("paste").value = JSON.stringify({ exercises: [{ name: "X", pics: ["javascript:1", "data:image/png;base64,AAAA", "ftp://x.example/p.jpg", "https://ok.example/p.jpg"] }, { name: "Y", pics: "https://no.example/p.jpg" }] });
  await b.submit("impform"); assert.match(b.$("mergesum").textContent, /Pictures load from ok\.example\./); await b.submit("merge");
  const got = Object.fromEntries(b.data.exercises.map(x => [x.name, x.pics])); assert.deepEqual(got.X, ["https://ok.example/p.jpg"]); assert.deepEqual(got.Y, []); b.close();
});
