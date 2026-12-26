// Spotify-Login (PKCE, ohne Geheimschlüssel) und die wenigen Abfragen, die wir brauchen.
// Der Zugang bleibt auf diesem Gerät. Ins private Projekt kommen nur Musikdaten.
import { LANG, tx } from "./sprache.js";
import * as deezer from "./deezer.js";
import { isChapter, songKey } from "./kern.js";
import { file, update } from "./speicher.js";
                                                

const API = "https://api.spotify.com/v1", ACCOUNTS = "https://accounts.spotify.com";
const HISTORY = "user-read-recently-played", SCOPES = `${HISTORY} user-library-read user-top-read playlist-read-private playlist-modify-private`;
const BOX = "cratedive-spotify", PENDING = "cratedive-anmeldung";
/** spotify.json im privaten Projekt */
                                                                                                                                                                    
                                                                                                                                                                       
                                                                             

const EMPTY         = { client_id: "", known: [], top: [], uris: {}, lists: {}, spoken: {} };
export let shared = EMPTY;
let timerRuns = false, token                                          = null, refreshing                         = null;
const mine = ()                                               => JSON.parse(localStorage.getItem(BOX) ?? "null");
const redirect = () => location.origin + location.pathname;
const month = (back = 0) => { const d = new Date(); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - back)).toISOString().slice(0, 7); };
const COPY = "cratedive-spotifykopie";
const remember = () => { try { localStorage.setItem(COPY, JSON.stringify(shared)); } catch { /* voll: dann eben jedes Mal laden */ } };
/** Letzter bekannter Stand von diesem Gerät */
export function local()          {
  const copy = JSON.parse(localStorage.getItem(COPY) ?? "null");
  if (copy) shared = { ...EMPTY, ...copy };
  return !!copy;
}
const save = async (message        , edit                     ) => { shared = await update("spotify.json", EMPTY, message, edit); remember(); };

export async function start() {
  const [s, m] = await Promise.all([file        ("spotify.json"), file       (`gehoert/${month()}.json`)]);
  shared = { ...EMPTY, ...s };
  remember();
  timerRuns = !!m;
}
export const view = () => ({ connected: !!mine(), timer: timerRuns, timerCode: !!timerCode, history: timerRuns || !!mine()?.history, client_id: shared.client_id, known: shared.known.length, top: shared.top.map((a) => a.name), redirect: redirect(), lists: shared.lists });

/* ---------- Anmelden ---------- */
const b64 = (b            ) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
const random = () => b64(crypto.getRandomValues(new Uint8Array(48)));
/** `timer`: Zugang für den stündlichen Zeitplan. Der darf nur den Hörverlauf lesen und braucht am Ende das Client secret. */
export async function login(id        , timer = false)                  {
  id = id.trim();
  if (!/^[0-9a-f]{32}$/i.test(id)) throw new Error(tx("Das ist keine Client ID. Sie hat 32 Zeichen, nur Ziffern und a bis f"));
  const state = random(), verifier = random();
  const challenge = b64(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));
  sessionStorage.setItem(PENDING, JSON.stringify({ state, verifier, id, timer }));
  if (timer) return `${ACCOUNTS}/authorize?` + new URLSearchParams({ response_type: "code", client_id: id, scope: HISTORY, redirect_uri: redirect(), state });
  return `${ACCOUNTS}/authorize?` + new URLSearchParams({ response_type: "code", client_id: id, scope: SCOPES, redirect_uri: redirect(), state, code_challenge_method: "S256", code_challenge: challenge });
}
/** Rücksprung von Spotify. Liefert null, wenn die Seite ganz normal geöffnet wurde. */
export async function comeBack()                         {
  const q = new URLSearchParams(location.search);
  if (!q.has("state")) return null;
  history.replaceState(null, "", location.pathname); // Code sofort aus der Adresszeile nehmen
  const p = JSON.parse(sessionStorage.getItem(PENDING) ?? "null");
  sessionStorage.removeItem(PENDING);
  if (!p || p.state !== q.get("state")) return tx("Die Antwort passt nicht zur Anmeldung, bitte nochmal verbinden");
  if (!q.get("code")) return tx("Du hast die Verbindung bei Spotify abgelehnt");
  if (p.timer) { timerCode = { id: p.id, code: q.get("code")  }; return "zeitplan"; }
  try {
    await fetchToken(p.id, { grant_type: "authorization_code", code: q.get("code") , redirect_uri: redirect(), code_verifier: p.verifier });
    if (shared.client_id !== p.id) await save("Spotify verbunden", (s) => { s.client_id = p.id; });
    return "ok";
  } catch (e) { return (e         ).message; }
}
let timerCode                                      = null;
/** Tauscht die Zustimmung gegen den Zugang für den Zeitplan. Secret und Zugang bleiben nur im Arbeitsspeicher. */
export async function timerToken(secret        )                  {
  secret = secret.trim();
  if (!timerCode) throw new Error(tx("Bitte fang nochmal mit „Bei Spotify zustimmen“ an"));
  if (!/^[0-9a-f]{32}$/i.test(secret)) throw new Error(tx("Das ist kein Client secret. Es hat 32 Zeichen, nur Ziffern und a bis f"));
  if (secret === timerCode.id) throw new Error(tx("Das ist die Client ID. Hier gehört das Client secret hin"));
  const r = await fetch(`${ACCOUNTS}/api/token`, {
    method: "POST", referrerPolicy: "no-referrer", headers: { Authorization: "Basic " + btoa(`${timerCode.id}:${secret}`) },
    body: new URLSearchParams({ grant_type: "authorization_code", code: timerCode.code, redirect_uri: redirect() }),
  }).catch(() => { throw new Error(tx("Spotify ist nicht erreichbar")); });
  const v = await r.json().catch(() => ({}));
  if (v.error === "invalid_client") throw new Error(tx("Dieses Client secret passt nicht zu deiner Client ID"));
  timerCode = null; // gilt nur einmal
  if (!v.refresh_token) throw new Error(tx("Das hat zu lange gedauert. Bitte fang nochmal mit „Bei Spotify zustimmen“ an"));
  return v.refresh_token;
}
export const disconnect = () => { localStorage.removeItem(BOX); token = null; };

async function fetchToken(id        , form                        )                  {
  const r = await fetch(`${ACCOUNTS}/api/token`, { method: "POST", referrerPolicy: "no-referrer", body: new URLSearchParams({ ...form, client_id: id }) }).catch(() => { throw new Error(tx("Spotify ist nicht erreichbar")); });
  const v = await r.json().catch(() => ({}));
  if (v.error === "invalid_grant") { disconnect(); throw new Error(tx("Die Spotify-Anmeldung ist abgelaufen. Verbinde dich in den Einstellungen neu")); }
  if (!r.ok || !v.access_token) throw new Error("Spotify: " + (v.error_description ?? tx("Anmeldung fehlgeschlagen")));
  localStorage.setItem(BOX, JSON.stringify({ refresh: v.refresh_token ?? mine()?.refresh, history: v.scope ? v.scope.split(" ").includes(HISTORY) : !!mine()?.history }));
  token = { value: v.access_token, until: Date.now() + (v.expires_in - 60) * 1000 };
  return token.value;
}
async function access()                  {
  if (token && Date.now() < token.until) return token.value;
  const m = mine();
  if (!m) throw new Error(tx("Spotify ist auf diesem Gerät nicht verbunden"));
  return (refreshing ??= fetchToken(shared.client_id, { grant_type: "refresh_token", refresh_token: m.refresh }).finally(() => { refreshing = null; }));
}
async function call(method        , path        , params                         = {}, body          )               {
  for (let i = 0; i < 4; i++) {
    const r = await fetch(`${API}/${path}?${new URLSearchParams(params)}`, { method, referrerPolicy: "no-referrer", headers: { Authorization: "Bearer " + (await access()), ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined })
      .catch((e) => { throw e instanceof TypeError ? new Error(tx("Spotify ist nicht erreichbar")) : e; });
    if (r.ok) return r.json();
    if (r.status === 401) { token = null; continue; }
    if (r.status === 429) {
      const wait = Number(r.headers.get("Retry-After") ?? 3);
      if (wait > 20) throw new Error(tx("Spotify bremst gerade. Versuch es in {0} Minuten nochmal", Math.ceil(wait / 60)));
      await new Promise((f) => setTimeout(f, (wait + 1) * 1000));
      continue;
    }
    throw new Error(`Spotify (${r.status}): ${(await r.json().catch(() => null))?.error?.message ?? tx("abgelehnt")}`);
  }
  throw new Error(tx("Spotify antwortet gerade nicht richtig"));
}
/** Alle Seiten einer Liste, höchstens `max` Einträge. */
async function pages(path        , params                        , max        )                 {
  const out        = [];
  while (out.length < max) {
    const v = await call("GET", path, { ...params, limit: "50", offset: String(out.length) });
    out.push(...(v.items ?? []));
    if (!v.items?.length || !v.next) break;
  }
  return out;
}

/* ---------- Auswerten ---------- */
const names = (t     )           => (t?.artists ?? []).map((a     ) => a.name).filter(Boolean);
/** Ein Schlüssel je Künstler, weil Deezer oft einen anderen zuerst nennt. */
const keys = (t     ) => (t?.name ? names(t).map((a) => songKey(a, t.name)) : []);
const image = (l     )                => (l?.[1] ?? l?.[0])?.url ?? null;
const link = (u         ) => (typeof u === "string" && u.startsWith("https://open.spotify.com/") ? u : null);
const year = (album     ) => Number(album?.release_date?.slice(0, 4)) || null;

/** Welche Namen sind Hörbuch-Autoren? Jeder wird nur einmal nachgeschlagen. */
async function spoken(list          )                       {
  const open = [...new Set(list)].filter((n) => !(n in shared.spoken)), found                          = {};
  await Promise.all(open.map(async (n) => { try { found[n] = await deezer.isSpoken(n); } catch { /* beim nächsten Mal */ } }));
  if (Object.keys(found).length) await save("Hörbücher erkannt", (s) => { Object.assign(s.spoken, found); });
  return new Set(list.filter((n) => shared.spoken[n]));
}
export async function sync() {
  const known = new Set        ();
  for (const x of await pages("me/tracks", {}, 10_000)) keys(x.track).forEach((k) => known.add(k));
  for (const time_range of ["short_term", "medium_term", "long_term"]) for (const t of await pages("me/top/tracks", { time_range }, 50)) keys(t).forEach((k) => known.add(k));
  const all = (await pages("me/top/artists", { time_range: "medium_term" }, 50)).map((a) => a.name          ), talks = await spoken(all);
  const top = (await Promise.all(all.filter((n) => !talks.has(n)).slice(0, 20).map((n) => deezer.artist(n).catch(() => undefined)))).filter((a) => !!a);
  await save("Mit Spotify abgeglichen", (s) => { s.known = [...known]; s.top = top; });
}
/** Meistgehört je Zeitraum. Spotify nennt nur die Reihenfolge, keine Zahlen. */
export async function stats() {
  await access(); // einmal vorab erneuern
  const get = async (kind        , time_range        ) => {
    const page = async (offset        ) => (await call("GET", `me/top/${kind}`, { time_range, limit: "50", offset })).items ?? [];
    const first = await page("0");
    return first.length === 50 ? [...first, ...(await page("50").catch(() => []))] : first; // damit ohne Hörbücher noch 50 übrig bleiben
  };
  const ranges = ["short_term", "medium_term", "long_term"];
  const raw = await Promise.all(ranges.map((r) => Promise.all([get("artists", r), get("tracks", r)])));
  const talks = await spoken(raw.flatMap(([a]) => a.map((x     ) => x.name)));
  return Object.fromEntries(raw.map(([a, t], i) => [ranges[i], {
    artists: a.map((x     ) => ({ id: x.id, name: x.name, image: image(x.images), url: link(x.external_urls?.spotify), spoken: talks.has(x.name) })),
    tracks: t.map((x     ) => ({ id: x.id, name: x.name, artists: names(x), image: image(x.album?.images), url: link(x.external_urls?.spotify), year: year(x.album), spoken: isChapter(x.name) || names(x).some((n) => talks.has(n)) })),
  }]));
}
/** Was der Zeitplan gesammelt hat, dazu die letzten Minuten direkt von Spotify. */
export async function plays() {
  const months = (await Promise.all([month(1), month()].map((m) => file       (`gehoert/${m}.json`)))).filter((m) => !!m);
  let live        = [], error                = null;
  if (mine()?.history) try { live = (await call("GET", "me/player/recently-played", { limit: "50" })).items ?? []; } catch (e) { error = (e         ).message; }
  const all = new Map(months.flatMap((m) => m.plays).map((p) => [p.at, p]));
  for (const x of live) if (!all.has(x.played_at)) all.set(x.played_at, { at: x.played_at, id: x.track.id ?? x.track.name, name: x.track.name, artists: names(x.track), image: image(x.track.album?.images), url: link(x.track.external_urls?.spotify), year: year(x.track.album), ms: x.track.duration_ms ?? 0 });
  const list = [...all.values()].sort((a, b) => (a.at < b.at ? -1 : 1)), talks = await spoken(list.flatMap((p) => p.artists));
  const seen = months.map((m) => m.checked ?? "").sort().at(-1);
  if (seen && Date.now() - Date.parse(seen) > 36 * 36e5) error = tx("Der Zeitplan hat sich seit {0} nicht gemeldet. Vielleicht ist sein Spotify-Zugang nach 180 Tagen abgelaufen", new Date(seen).toLocaleDateString(LANG));
  return { plays: list.map((p) => ({ ...p, url: link(p.url), spoken: isChapter(p.name) || p.artists.some((a) => talks.has(a)) })), gaps: months.flatMap((m) => m.gaps), error };
}

/* ---------- Playlist zu Spotify ---------- */
async function find(t       )                              {
  const search = async (q        ) => (await call("GET", "search", { type: "track", limit: "10", q })).tracks?.items ?? [];
  const code = await deezer.isrc(t.id).catch(() => "");
  const hit = code && (await search(`isrc:${code}`))[0]?.uri;
  if (hit) return hit;
  // Lieber genau dieselbe Fassung, sonst eine andere desselben Songs.
  const want = songKey(t.artist, t.title), found = (await search(`${t.artist} ${t.title}`)).filter((x     ) => keys(x).includes(want));
  return (found.find((x     ) => x.name.toLowerCase() === t.title.toLowerCase()) ?? found[0])?.uri;
}
/** Adresse des Songs bei Spotify. Ohne Verbindung, ohne Treffer oder nach 3 Sekunden wird es die Suche. */
export async function songLink(t       )                  {
  const late = new Promise           ((r) => setTimeout(r, 3000)); // danach blockiert der Browser neue Fenster
  const uri = shared.uris[t.id] ?? (mine() ? await Promise.race([find(t).catch(() => undefined), late]) : undefined);
  const id = /^spotify:track:(\w+)$/.exec(uri ?? "")?.[1];
  return id ? "https://open.spotify.com/track/" + id : "https://open.spotify.com/search/" + encodeURIComponent(`${t.artist} ${t.title}`);
}
/** Legt die Playlist bei Spotify an oder ergänzt sie. Entfernt dort nie etwas. */
export async function exportList(id        , name        , songs         ) {
  const uris = new Set        (), missing           = [], fresh                         = {};
  for (const t of songs) {
    const uri = shared.uris[t.id] ?? (await find(t));
    if (uri) { uris.add(uri); fresh[t.id] = uri; } else missing.push(`${t.artist} – ${t.title}`);
  }
  if (!uris.size) throw new Error(tx("Keiner dieser Songs wurde bei Spotify gefunden"));
  // Wurde die Playlist bei Spotify gelöscht, legen wir sie neu an.
  let list = shared.lists[id];
  if (list && !(await pages("me/playlists", {}, 2000)).some((p) => p.id === list)) list = "";
  const created = !list;
  if (created) list = (await call("POST", "me/playlists", {}, { name, public: false })).id;
  else for (const x of await pages(`playlists/${list}/items`, {}, 10_000)) uris.delete((x.item ?? x.track)?.uri);
  await save("Playlist zu Spotify übertragen", (s) => { s.lists[id] = list; Object.assign(s.uris, fresh); });
  const add = [...uris];
  for (let i = 0; i < add.length; i += 100) await call("POST", `playlists/${list}/items`, {}, { uris: add.slice(i, i + 100) });
  return { created, added: add.length, missing };
}
