// Verbindet Oberfläche, Kern, Deezer, Spotify und Speicher. Ersetzt den früheren Server.
import { tx } from "./sprache.js";
import * as deezer from "./deezer.js";
import { basis, Filter, isBlocked, rank, secondChances, shuffle, sources,         } from "./kern.js";
import { backup, change, current, flush, local, pull } from "./speicher.js";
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
    if (t?.preview) return [{ ...t, genre: old.genre, reason: tx("Zweite Chance"), again: true }];
  }
  return [];
}
/** Neue Songs, in „Passt zu dir“ ab und zu mit einem Vielleicht von früher vorneweg. */
async function next(cat        , target               , exclude         , wish      )                   {
  if (cat === "wish") return chosen(wish, exclude);
  const [old, fresh] = await Promise.all([cat === "foryou" && target == null ? secondChance(exclude) : [], discover(cat, target, exclude)]);
  return [...old, ...fresh];
}
/** Ähnliche Künstler nachladen und merken. */
async function learn(list          )                   {
  let failed          = null;
  await Promise.all(list.map(async (a) => { try { related.set(a.id, await deezer.related(a.id)); } catch (e) { failed = e; } }));
  if (list.length) try { localStorage.setItem(RELATED, JSON.stringify([...related])); } catch { /* voll: dann eben neu laden */ }
  return failed;
}
let learning = false;
/** Den Rest in Ruhe hinterher, damit er die nächsten Songs nicht aufhält. */
async function learnLater(list          ) {
  if (learning) return;
  learning = true;
  for (let i = 0; i < list.length;) { await new Promise((r) => setTimeout(r, 1000)); if (deezer.calm()) { await learn(list.slice(i, i + 4)); i += 4; } }
  learning = false;
}
/** Beliebteste Songs je Künstler, damit nicht jeder Swipe neu fragt */
const shelf = new Map                                                        ();
async function topOf(a        , limit = 15)                   {
  const old = shelf.get(a.id);
  if (old && old.limit >= limit && Date.now() - old.at < 6e5) return old.tracks; // Hörproben-Links laufen ab
  const tracks = await deezer.top(a.id, limit);
  shelf.set(a.id, { at: Date.now(), limit, tracks });
  return tracks;
}
/** Songs der gewählten Künstler und Genres, bunt gemischt. */
async function chosen(wish      , exclude         )                   {
  const s = current(), filter = new Filter([...s.playlists.flatMap((p) => p.songs.map((x) => x.track)), ...s.votes.map((v) => v.track), ...exclude], spotify.shared.known, s.blocked);
  const pickFrom = (tracks         , reason        , n        ) => {
    const out          = [];
    for (const t of shuffle(tracks, (_, i) => 1 / (i + 8))) if (out.length < n && filter.allows(t)) { filter.add(t); out.push({ ...t, reason }); }
    return out;
  };
  let failed          = null;
  const quiet = (job                  ) => job.catch((e) => { failed = e; return []           ; });
  const each = Math.max(2, Math.ceil(6 / Math.max(1, wish.genres.length + wish.artists.length)));
  const parts = await Promise.all([
    ...shuffle(wish.artists, () => 1).slice(0, 6).map(async (a) => {
      const own = pickFrom(await quiet(topOf(a, 100)), tx("Weil du {0} gewählt hast", a.name), each);
      if (own.length) return own;
      if (!related.has(a.id)) failed = (await learn([a])) ?? failed; // alles gehört: weiter mit ähnlichen
      const like = shuffle((related.get(a.id) ?? []).slice(0, 12), () => 1).slice(0, 3);
      return (await Promise.all(like.map(async (x) => pickFrom(await quiet(topOf(x)), tx("Ähnlich wie {0}", a.name), 1)))).flat();
    }),
    ...shuffle(wish.genres, () => 1).slice(0, 6).map(async (id) => {
      const name = deezer.GENRES.find(([k]) => k === id)?.[1] ?? "", [hits, mix] = await Promise.all([quiet(deezer.chart(id)), quiet(deezer.radio(id))]);
      const half = Math.ceil(each / 2);
      return [...pickFrom(hits, tx("{0}, gerade in den Charts", name), half), ...pickFrom(mix, tx("{0}, aus dem Radio", name), each - half + 1)];
    }),
  ]);
  const out = shuffle(parts.flat(), () => 1);
  if (!out.length && failed) throw failed;
  return out;
}
async function discover(cat        , target               , exclude         )                   {
  const s = current(), [songs, votes] = basis(s, target);
  if (target != null && !songs.length) throw new Error(tx("Diese Playlist ist leer, daraus lässt sich nichts ableiten"));
  const src = sources(songs, votes), used = new Set([...s.votes.slice(-8).map((v) => v.track.artist_id), ...exclude.map((t) => t.artist_id)]);
  // Lieblingskünstler aus Spotify zählen wie ein „Vielleicht“, wenn sie hier noch neu sind.
  if (target == null) for (const artist of spotify.shared.top) if (!src.some((x) => x.artist.id === artist.id)) src.push({ artist, weight: 0.5, seed: true });
  const filter = new Filter([...s.playlists.flatMap((p) => p.songs.map((x) => x.track)), ...s.votes.map((v) => v.track), ...exclude], spotify.shared.known, s.blocked);
  const out          = [];
  if (!src.length && cat !== "wildcard") cat = "charts"; // ganz neu: noch kein Geschmack bekannt
  if (cat === "charts" || cat === "wildcard") {
    const [id, reason] = cat === "charts" ? [0, tx("Gerade in den Charts")] : ((g) => [g[0], tx("Aus einer anderen Ecke: ") + g[1]]         )(GENRES[Math.floor(Math.random() * GENRES.length)]);
    for (const t of shuffle(await deezer.chart(id), (_, i) => 1 / (i + 10))) {
      if (!filter.allows(t) || used.has(t.artist_id)) continue;
      filter.add(t);
      used.add(t.artist_id);
      if (out.push({ ...t, reason }) >= 4) break;
    }
    return out;
  }
  let failed          = null;
  // Erst die wichtigsten Künstler, der Rest kommt im Hintergrund.
  const order = [...src].sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight)).map((x) => x.artist), missing = order.filter((a) => !related.has(a.id)), first = Math.max(0, 12 - (order.length - missing.length));
  failed = await learn(missing.slice(0, first));
  if (missing.length > first) void learnLater(missing.slice(first));
  const list = rank(src, related).filter((c) => !used.has(c.artist.id) && !isBlocked(s.blocked, c.artist.name, "") && (cat !== "hidden" || (c.artist.nb_fan >= 2000 && c.artist.nb_fan < 250_000))).slice(0, 60);
  const since = new Date(Date.now() - 180 * 864e5).toISOString().slice(0, 10);
  const tries = shuffle(list, (x) => x.score ** 2).slice(0, 25);
  // Immer sechs Künstler gleichzeitig fragen statt einen nach dem anderen.
  for (let i = 0; i < tries.length && out.length < 4; i += 6) {
    const found = await Promise.all(tries.slice(i, i + 6).map(async (c) => { try { return { c, tracks: await (cat === "new" ? deezer.newest(c.artist.id, since) : topOf(c.artist)) }; } catch (e) { failed = e; return { c, tracks: [] }; } }));
    for (const { c, tracks } of found) {
      // Weiter oben = beliebter, also eher ein Banger.
      const t = shuffle(tracks, (_, i) => 1 / (i + 2)).find((x) => filter.allows(x));
      if (!t) continue;
      filter.add(t);
      out.push({ ...t, reason: tx("Weil du {0} magst", c.because.join(tx(" und "))) });
    }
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
  /** Stand von diesem Gerät, null beim allerersten Mal */
  local: () => (local() && spotify.local() ? structuredClone(current()) : null),
  pull: async () => { await pull(); void flush().catch(() => {}); /* Liegengebliebenes sofort hinterher */ return structuredClone(current()); },
  next: (b) => next(b.cat, b.list, b.exclude, b.wish),
  /** Künstler, die du magst, als Vorschläge für die Auswahl */
  "artists/mine": () => {
    const s = current(), list = sources(...basis(s, null)).filter((x) => x.weight > 0).sort((a, b) => b.weight - a.weight).map((x) => x.artist);
    return [...list, ...spotify.shared.top.filter((a) => !list.some((x) => x.id === a.id))].slice(0, 12);
  },
  "tracks/search": async (b) => (await deezer.searchTracks(text(b.q))).filter((t) => t.preview),
  "artists/search": (b) => deezer.searchArtists(text(b.q)),
  vote: (b) => {
    const { again, ...track } = b.track;
    heard.delete(track.id); heard.set(track.id, track.preview);
    // Ohne Wertung heißt bei einer zweiten Chance: Es bleibt beim Vielleicht.
    return run({ do: "vote", at: Date.now(), track, rating: again && b.rating === "skip" ? "bit" : b.rating, ...(again && { again }), ...(b.list != null && { list: b.list }), ...(b.cat && { cat: b.cat }) });
  },
  undo: async () => {
    // Den letzten Swipe von diesem Gerät, nicht den vom anderen.
    const votes = current().votes, v = votes.findLast((x) => heard.has(x.track.id)) ?? votes.at(-1);
    if (!v) return null;
    const preview = heard.get(v.track.id) ?? (await deezer.single(v.track.id)).preview;
    heard.delete(v.track.id);
    return { track: { ...v.track, preview, ...(v.first && { again: true }) }, list: v.list ?? null, cat: v.cat ?? null, state: run({ do: "undo", at: Date.now(), id: v.track.id, ...(v.first && { again: true }) }) };
  },
  playlist: (b) => {
    const name = text(b.name), at = Date.now(), songs           = b.songs ?? [];
    if (["create", "rename"].includes(b.do) && !name) throw new Error(tx("Es fehlt ein Name"));
    return run(b.do === "create" ? { do: "create", at, id: at, name, songs } : b.do === "rename" ? { do: "rename", at, id: b.id, name } : b.do === "delete" ? { do: "delete", at, id: b.id } : { do: b.do, at, id: b.id, songs, ...(b.tracks && { tracks: b.tracks.map((t       ) => ({ ...t, preview: "", reason: "" })) }) });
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
    if (!p) throw new Error(tx("Diese Playlist gibt es nicht mehr"));
    return spotify.exportList(p.id, p.name, p.songs.map((x) => x.track));
  },
};
export const api = async    (path        , body          = {})             => (await ROUTES[path](body))     ;
