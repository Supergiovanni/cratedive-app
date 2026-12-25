// Verbindet Oberfläche, Kern, Deezer, Spotify und Speicher. Ersetzt den früheren Server.
import * as deezer from "./deezer.js";
import { basis, Filter, isBlocked, rank, secondChances, shuffle, sources,         } from "./kern.js";
import { backup, change, current, flush, pull } from "./speicher.js";
import * as spotify from "./spotify.js";
                                                

/** Pop fehlt hier, das ist ja keine andere Ecke. */
const GENRES = deezer.GENRES.filter(([id]) => id !== 132);
/** Ähnliche Künstler ändern sich kaum, daher auf dem Gerät gemerkt. */
const RELATED = "cratedive-aehnlich", related = new Map                  (JSON.parse(localStorage.getItem(RELATED) ?? "[]"));

/** Höchstens jeder zehnte Song ist eine zweite Chance. */
async function secondChance(exclude         )                   {
  const s = current();
  if (exclude.some((t) => t.again) || s.votes.slice(-9).some((v) => v.first)) return [];
  for (const old of shuffle(secondChances(s), () => 1).slice(0, 3)) {
    const t = await deezer.single(old.id).catch(() => undefined);
    if (t?.preview) return [{ ...t, genre: old.genre, reason: "Zweite Chance", again: true }];
  }
  return [];
}
/** Neue Songs, in „Passt zu dir“ ab und zu mit einem Vielleicht von früher vorneweg. */
async function next(cat        , target               , exclude         )                   {
  const [old, fresh] = await Promise.all([cat === "foryou" && target == null ? secondChance(exclude) : [], discover(cat, target, exclude)]);
  return [...old, ...fresh];
}
async function discover(cat        , target               , exclude         )                   {
  const s = current(), [songs, votes] = basis(s, target);
  if (target != null && !songs.length) throw new Error("Diese Playlist ist leer, daraus lässt sich nichts ableiten");
  const src = sources(songs, votes), used = new Set([...s.votes.slice(-8).map((v) => v.track.artist_id), ...exclude.map((t) => t.artist_id)]);
  // Lieblingskünstler aus Spotify zählen wie ein „Vielleicht“, wenn sie hier noch neu sind.
  if (target == null) for (const artist of spotify.shared.top) if (!src.some((x) => x.artist.id === artist.id)) src.push({ artist, weight: 0.5, seed: true });
  const filter = new Filter([...s.playlists.flatMap((p) => p.songs.map((x) => x.track)), ...s.votes.map((v) => v.track), ...exclude], spotify.shared.known, s.blocked);
  const out          = [];
  if (!src.length && cat !== "wildcard") cat = "charts"; // ganz neu: noch kein Geschmack bekannt
  if (cat === "charts" || cat === "wildcard") {
    const [id, reason] = cat === "charts" ? [0, "Gerade in den Charts"] : ((g) => [g[0], "Aus einer anderen Ecke: " + g[1]]         )(GENRES[Math.floor(Math.random() * GENRES.length)]);
    for (const t of shuffle(await deezer.chart(id), (_, i) => 1 / (i + 10))) {
      if (!filter.allows(t) || used.has(t.artist_id)) continue;
      filter.add(t);
      used.add(t.artist_id);
      if (out.push({ ...t, reason }) >= 4) break;
    }
    return out;
  }
  let failed          = null;
  const missing = src.filter((x) => !related.has(x.artist.id));
  await Promise.all(missing.map(async (x) => { try { related.set(x.artist.id, await deezer.related(x.artist.id)); } catch (e) { failed = e; } }));
  if (missing.length) try { localStorage.setItem(RELATED, JSON.stringify([...related])); } catch { /* voll: dann eben neu laden */ }
  const list = rank(src, related).filter((c) => !used.has(c.artist.id) && !isBlocked(s.blocked, c.artist.name, "") && (cat !== "hidden" || (c.artist.nb_fan >= 2000 && c.artist.nb_fan < 250_000))).slice(0, 60);
  const since = new Date(Date.now() - 180 * 864e5).toISOString().slice(0, 10);
  for (const c of shuffle(list, (x) => x.score ** 2).slice(0, 25)) {
    let tracks         ;
    try { tracks = await (cat === "new" ? deezer.newest(c.artist.id, since) : deezer.top(c.artist.id)); } catch (e) { failed = e; continue; }
    // Weiter oben = beliebter, also eher ein Banger.
    const t = shuffle(tracks, (_, i) => 1 / (i + 2)).find((x) => filter.allows(x));
    if (!t) continue;
    filter.add(t);
    if (out.push({ ...t, reason: `Weil du ${c.because.join(" und ")} magst` }) >= 4) break;
  }
  if (!out.length && failed) throw failed;
  return out;
}

/** Hörproben der letzten Wertungen, damit „Zurück“ sofort geht. */
const heard = new Map                ();
const run = (op    ) => { change(op); return structuredClone(current()); };
const text = (x         ) => String(x ?? "").trim().slice(0, 80);
/** Alles, was die Oberfläche fragen oder ändern kann. */
const ROUTES                                      = {
  state: () => structuredClone(current()),
  pull: async () => { await pull(); return structuredClone(current()); },
  next: (b) => next(b.cat, b.list, b.exclude),
  vote: (b) => {
    const { again, ...track } = b.track;
    heard.set(track.id, track.preview);
    // Ohne Wertung heißt bei einer zweiten Chance: Es bleibt beim Vielleicht.
    return run({ do: "vote", at: Date.now(), track, rating: again && b.rating === "skip" ? "bit" : b.rating, ...(again && { again }), ...(b.list != null && { list: b.list }), ...(b.cat && { cat: b.cat }) });
  },
  undo: async () => {
    const v = current().votes.at(-1);
    if (!v) return null;
    const preview = heard.get(v.track.id) ?? (await deezer.single(v.track.id)).preview;
    return { track: { ...v.track, preview, ...(v.first && { again: true }) }, list: v.list ?? null, cat: v.cat ?? null, state: run({ do: "undo", at: Date.now(), id: v.track.id, ...(v.first && { again: true }) }) };
  },
  playlist: (b) => {
    const name = text(b.name), at = Date.now(), songs           = b.songs ?? [];
    if (["create", "rename"].includes(b.do) && !name) throw new Error("Es fehlt ein Name");
    return run(b.do === "create" ? { do: "create", at, id: at, name, songs } : b.do === "rename" ? { do: "rename", at, id: b.id, name } : b.do === "delete" ? { do: "delete", at, id: b.id } : { do: b.do, at, id: b.id, songs });
  },
  block: (b) => run({ do: "block", at: Date.now(), name: text(b.name), on: b.on === true }),
  reset: async () => { await backup(); const s = run({ do: "reset", at: Date.now() }); await flush(); return s; },
  genre: (b) => deezer.genre(b.id),
  preview: async (b) => ({ url: (await deezer.single(b.id)).preview }),
  spotify: () => spotify.view(),
  "spotify/plays": () => spotify.plays(),
  "spotify/stats": () => spotify.stats(),
  "spotify/start": async (b) => ({ url: await spotify.login(b.client_id, b.timer) }),
  "spotify/timer": async (b) => ({ token: await spotify.timerToken(b.secret) }),
  "spotify/link": async (b) => ({ url: await spotify.songLink(b.track) }),
  "spotify/sync": async () => { await spotify.sync(); return spotify.view(); },
  "spotify/disconnect": () => { spotify.disconnect(); return spotify.view(); },
  "spotify/export": async (b) => {
    const p = current().playlists.find((x) => x.id === b.id);
    if (!p) throw new Error("Diese Playlist gibt es nicht mehr");
    return spotify.exportList(p.id, p.name, p.songs.map((x) => x.track));
  },
};
export const api = async    (path        , body          = {})             => (await ROUTES[path](body))     ;
