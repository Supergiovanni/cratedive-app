// Liest und schreibt das private GitHub-Projekt. Der Schlüssel verlässt das Gerät nur Richtung api.github.com.
import { tx } from "./sprache.js";
import { apply,         } from "./kern.js";
                                        

const BOX = "cratedive-zugang", OPS = "cratedive-offen", COPY = "cratedive-kopie";
                                                     
const read =    (k        )           => JSON.parse(localStorage.getItem(k) ?? "null");
let access = read        (BOX);
export const signedIn = () => !!access;
export const repoName = () => access?.repo ?? "";
export function signOut() { for (const k of Object.keys(localStorage)) if (k.startsWith("cratedive-")) localStorage.removeItem(k); access = null; }

class Refused extends Error { status        ; constructor(status        , text        ) { super(text); this.status = status; } }
const url = (path = "", a = access ) => `https://api.github.com/repos/${a.repo}${path}`;
async function call(where        , a        , init              = {}, raw = false)                    {
  let r          ;
  try {
    r = await fetch(where, { ...init, cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer", headers: { Authorization: "Bearer " + a.key, Accept: raw ? "application/vnd.github.raw+json" : "application/vnd.github+json" } });
  } catch { throw new Refused(0, tx("GitHub ist nicht erreichbar")); }
  if (r.status === 401) throw new Refused(401, tx("Dein Schlüssel ist abgelaufen oder gelöscht. Melde dich in den Einstellungen ab und trag einen neuen ein"));
  return r;
}

/** Prüft den Schlüssel, bevor er gespeichert wird. Zu mächtige Schlüssel werden abgelehnt. */
export async function signIn(repo        , key        ) {
  const a = { repo: repo.trim(), key: key.trim() };
  if (!/^[\w.-]+\/[\w.-]+$/.test(a.repo)) throw new Error(tx("Das Projekt schreibt man so: name/cratedive-data"));
  if (!a.key.startsWith("github_pat_")) throw new Error(tx("Bitte nimm einen „Fine-grained“-Schlüssel. Er beginnt mit github_pat_ und öffnet nur dieses eine Projekt"));
  const r = await call(url("", a), a).catch((e) => { throw e.status === 401 ? new Error(tx("Dieser Schlüssel stimmt nicht oder ist abgelaufen. Kopier ihn nochmal ganz oder mach einen neuen")) : e; });
  if (!r.ok) throw new Error(tx("Dieses Projekt gibt es nicht, oder der Schlüssel darf nicht hinein"));
  const info = await r.json();
  if (info.private !== true) throw new Error(tx("Halt: Dieses Projekt ist öffentlich. Stell es auf GitHub erst auf „Private“"));
  if (!info.permissions?.push) throw new Error(tx("Der Schlüssel darf nur lesen. Er braucht „Contents: Read and write“"));
  localStorage.setItem(BOX, JSON.stringify(a));
  access = a;
}

const encode = (text        ) => { let s = ""; for (const b of new TextEncoder().encode(text)) s += String.fromCharCode(b); return btoa(s); };
/** Datei samt Versionsnummer. Fehlt sie, kommt null zurück. */
async function load   (path        )                                           {
  const dir = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "", name = path.slice(path.lastIndexOf("/") + 1);
  const l = await call(url(`/contents/${dir}`), access );
  if (l.status === 404) return null;
  if (!l.ok) throw new Refused(l.status, tx("GitHub antwortet gerade nicht richtig"));
  const sha = (await l.json()).find((f     ) => f.name === name)?.sha;
  if (!sha) return null;
  const r = await call(url(`/git/blobs/${sha}`), access , {}, true); // auch für Dateien über 1 MB
  if (!r.ok) throw new Refused(r.status, tx("GitHub antwortet gerade nicht richtig"));
  return { sha, data: await r.json() };
}
async function store(path        , data         , sha                    , message        ) {
  const r = await call(url(`/contents/${path}`), access , { method: "PUT", body: JSON.stringify({ message, content: encode(JSON.stringify(data)), ...(sha && { sha }) }) });
  if (!r.ok) throw new Refused(r.status, r.status === 403 ? tx("Der Schlüssel darf hier nicht schreiben") : tx("Speichern bei GitHub ging nicht"));
}
/** Lesen, ändern, schreiben. War ein anderes Gerät schneller, nochmal von vorn. */
export async function update   (path        , empty   , message        , edit                )             {
  for (let i = 0; ; i++) {
    const old = await load   (path), d = old?.data ?? structuredClone(empty);
    edit(d);
    try { await store(path, d, old?.sha, message); return d; }
    catch (e) { if (i >= 4 || ![409, 422].includes((e           ).status)) throw e; await new Promise((r) => setTimeout(r, 400 * (i + 1))); }
  }
}
export const file = async    (path        ) => (await load   (path))?.data ?? null;

/* ---------- Swipes und Playlists ---------- */
const NONE        = { votes: [], playlists: [], blocked: [] };
const ops = ()       => read      (OPS) ?? [];
let state        = structuredClone(NONE), timer = 0, running                       = null;
export const current = () => state;
export const openOps = () => ops().length;
let onError = (_       ) => {};
export const whenFailing = (f                    ) => { onError = f; };

/** Zeigt sofort die Änderung und schickt sie gesammelt nach ein paar Sekunden zu GitHub. */
export function change(op    ) {
  apply(state, op);
  localStorage.setItem(OPS, JSON.stringify([...ops(), op]));
  clearTimeout(timer);
  timer = setTimeout(() => void flush().catch(onError), 2000);
}
/** Holen und Speichern nie gleichzeitig, sonst überschreibt ein alter Stand frische Swipes. */
let line                   = Promise.resolve();
const queued =    (job                  )             => { const p = line.then(job, job); line = p.catch(() => {}); return p; };
/** GitHub zeigt kurz nach dem Speichern manchmal noch den alten Stand. Gesendetes bleibt darum eine Minute vorgemerkt. */
let sent                              = [];
export function flush()                {
  return (running ??= queued(async () => {
    const todo = ops();
    if (!todo.length) return;
    const saved = await update       ("swipes.json", NONE, todo.length === 1 ? "1 Änderung" : `${todo.length} Änderungen`, (d) => todo.forEach((o) => apply(d, o)));
    sent.push(...todo.map((op) => ({ op, until: Date.now() + 6e4 })));
    const rest = ops().slice(todo.length);
    take(saved, rest);
    if (rest.length) { clearTimeout(timer); timer = setTimeout(() => void flush().catch(onError), 500); } // kam während des Speicherns dazu
  }).finally(() => { running = null; }));
}
function take(remote       , open      ) {
  localStorage.setItem(COPY, JSON.stringify(remote));
  localStorage.setItem(OPS, JSON.stringify(open));
  state = remote;
  open.forEach((o) => apply(state, o));
}
/** Letzte Kopie von diesem Gerät, damit es ohne Warten losgeht. */
export function local()          {
  const copy = read       (COPY);
  if (copy) take(copy, ops());
  return !!copy;
}
/** Neuester Stand von GitHub. Ohne Netz geht es mit der letzten Kopie weiter. */
export const pull = ()                => queued(async () => {
  try {
    const remote = (await load       ("swipes.json"))?.data ?? structuredClone(NONE);
    sent = sent.filter((x) => x.until > Date.now());
    // Nur nachtragen, was dort wirklich noch fehlt.
    if (sent.some(({ op }) => op.do === "vote" && !remote.votes.some((v) => v.track.id === op.track.id && (v.at ?? 0) >= op.at) && !sent.some((u) => u.op.do === "undo" && u.op.id === op.track.id))) sent.forEach((x) => apply(remote, x.op));
    take(remote, ops());
  } catch (e) {
    const copy = read       (COPY);
    if (!copy || (e           ).status === 401) throw e;
    take(copy, ops());
  }
});
/** Vor dem Zurücksetzen kommt der alte Stand in eine eigene Datei. */
export async function backup() {
  await flush();
  const old = await load       ("swipes.json");
  if (old) await store(`sicherung/swipes-${new Date().toISOString().slice(0, 19).replace(/:/g, "-")}.json`, old.data, undefined, "Sicherung vor dem Zurücksetzen");
}
addEventListener("visibilitychange", () => { if (document.hidden && access) { clearTimeout(timer); flush().catch(() => {}); } });
