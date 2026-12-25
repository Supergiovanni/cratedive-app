// Fragt Deezer über den abgeschotteten Rahmen. Limit: 50 Anfragen in 5 Sekunden.
import { isChapter } from "./kern.js";
                                                

export const GENRES                     = [[132, "Pop"], [116, "Rap"], [152, "Rock"], [113, "Dance"], [165, "R&B"], [85, "Alternative"], [106, "Electro"], [466, "Folk"], [144, "Reggae"], [129, "Jazz"],
  [173, "Filme und Spiele"], [464, "Metal"], [169, "Soul und Funk"], [197, "Latin"], [98, "Klassik"]];

const frame = document.createElement("iframe");
frame.setAttribute("sandbox", "allow-scripts"); // bewusst ohne allow-same-origin
frame.hidden = true;
frame.src = "deezer-rahmen.html";
const waiting = new Map                          ();
let ready            ;
const isReady = new Promise      ((r) => (ready = r));
addEventListener("message", (e) => {
  if (e.source !== frame.contentWindow) return;
  if (e.data?.bereit) return ready();
  waiting.get(e.data?.n)?.(e.data.data);
});
document.body.append(frame);

let count = 0, slot = 0;
const sleep = (ms        ) => new Promise((r) => setTimeout(r, ms));
async function get(path        , query                                  = {})               {
  await isReady;
  for (let i = 0; i < 3; i++) {
    const now = Date.now(), go = Math.max(now, slot);
    slot = go + 110;
    await sleep(go - now);
    const n = ++count, q = new URLSearchParams(query                          ).toString();
    const v = await new Promise     ((done) => {
      waiting.set(n, done);
      setTimeout(done, 12_000, null);
      frame.contentWindow .postMessage({ n, path: path + (q && "?" + q) }, "*"); // der Rahmen hat keine eigene Herkunft
    });
    waiting.delete(n);
    if (!v) throw new Error("Deezer ist nicht erreichbar");
    if (!v.error) return v;
    if (v.error.code !== 4) throw new Error("Deezer: " + (v.error.message ?? "Fehler"));
    await sleep(1500);
  }
  throw new Error("Deezer ist gerade überlastet");
}
const str = (x         ) => (typeof x === "string" ? x : "");
const track = (v     )          => typeof v?.id === "number" && typeof v.artist?.id === "number" && v.title
  ? [{ id: v.id, title: str(v.title), artist: str(v.artist.name), artist_id: v.artist.id, cover: str(v.album?.cover_xl), album: str(v.album?.title), preview: str(v.preview), reason: "" }] : [];
const tracks = async (path        , limit        ) => ((await get(path, { limit })).data ?? []).flatMap(track)           ;
const artists = (v     )           => (v.data ?? []).map((a     ) => ({ id: a.id, name: str(a.name), nb_fan: a.nb_fan ?? 0 }));
const same = (a        , b        ) => a.toLowerCase() === b.toLowerCase();

export const single = async (id        ) => track(await get(`track/${id}`))[0];
/** Genre des Albums, zu dem der Song gehört. Einzelne Songs haben bei Deezer keins. */
export async function genre(id        )                  {
  const album = (await get(`track/${id}`)).album?.id;
  const g = album ? (await get(`album/${album}`)).genres?.data?.[0] : null;
  return g ? (GENRES.find(([k]) => k === g.id)?.[1] ?? str(g.name)) : "";
}
/** Weltweite Nummer der Aufnahme, um denselben Song bei Spotify zu finden. */
export const isrc = async (id        ) => str((await get(`track/${id}`)).isrc);
export const artist = async (name        ) => artists(await get("search/artist", { q: name, limit: 5 })).find((a) => same(a.name, name));
export const related = async (id        ) => artists(await get(`artist/${id}/related`, { limit: 25 }));
export const top = (id        ) => tracks(`artist/${id}/top`, 15);
export const chart = (genre        ) => tracks(`chart/${genre}/tracks`, 100);
/** Hörbuch-Autoren haben bei Deezer fast nur Kapitel, Musiker so gut wie keine. */
export async function isSpoken(name        ) {
  const own = ((await get("search", { q: name, limit: 50 })).data ?? []).filter((t     ) => same(str(t.artist?.name), name));
  return own.length > 0 && own.filter((t     ) => isChapter(str(t.title))).length >= own.length * 0.8;
}
/** Songs der neuesten Veröffentlichung, falls sie nicht älter als `since` (JJJJ-MM-TT) ist. */
export async function newest(id        , since        )                   {
  const albums = ((await get(`artist/${id}/albums`, { limit: 100 })).data ?? []).filter((a     ) => str(a.release_date) >= since);
  const a = albums.sort((x     , y     ) => (x.release_date < y.release_date ? 1 : -1))[0];
  if (!a) return [];
  // Nur Songs, bei denen der Künstler selbst vorne steht (keine Sampler).
  return (await tracks(`album/${a.id}/tracks`, 30)).filter((t) => t.artist_id === id).map((t) => ({ ...t, album: str(a.title), cover: str(a.cover_xl) }));
}
