// Der Geschmack: reine Rechnerei, kein Netz, kein Bildschirm.
                                                                                     

                                                                         
                                                                               

export const weightOf = (r        ) => (r === "bit" ? 0.5 : 1);

/** Womit gesucht wird. Mit `target` zählt nur diese Playlist, sonst alles, jeder Song einmal. */
export function basis(s       , target               )                   {
  if (target != null) return [s.playlists.find((p) => p.id === target)?.songs ?? [], s.votes.filter((v) => v.list === target && v.rating === "no")];
  const seen = new Set(s.votes.filter((v) => v.rating !== "skip").map((v) => v.track.id));
  return [s.playlists.flatMap((p) => p.songs).filter((x) => !seen.has(x.track.id) && seen.add(x.track.id)), s.votes];
}

/** Zählt Songs und Wertungen je Künstler zusammen. Überspringen zählt nicht. */
export function sources(songs        , votes        )           {
  const map = new Map                ();
  const add = (t       , w        , seed         ) => {
    const s = map.get(t.artist_id) ?? { artist: { id: t.artist_id, name: t.artist, nb_fan: 0 }, weight: 0, seed: false };
    s.weight += w;
    s.seed ||= seed;
    map.set(t.artist_id, s);
  };
  for (const s of songs) add(s.track, s.weight, true);
  for (const v of votes) if (v.rating !== "skip") add(v.track, { yes: 1, bit: 0.5, no: -0.7 }[v.rating], false);
  return [...map.values()];
}

/** Künstler, die zu mehreren Quellen passen, sammeln mehr Punkte. */
export function rank(src          , related                       )              {
  const acc = new Map                                                                    ();
  const at = (a        ) => acc.get(a.id) ?? acc.set(a.id, { artist: a, score: 0, why: [] }).get(a.id) ;
  for (const s of src) {
    // Wurzel: fünf Kanye-Songs sollen nicht alles andere übertönen.
    const base = Math.sign(s.weight) * Math.sqrt(Math.abs(s.weight)) * (s.weight < 0 ? 0.4 : 1);
    (related.get(s.artist.id) ?? []).forEach((a, i) => {
      const points = base * Math.max(0.1, 1 - i / 30), e = at(a);
      e.score += points;
      if (points > 0) e.why.push([points, s.artist.name]);
    });
  }
  for (const s of src) {
    if (s.seed && s.weight >= 0) {
      const e = acc.get(s.artist.id); // Diese Künstler kennt man schon.
      if (e) e.score *= 0.3;
    } else {
      const e = at(s.artist);
      e.score += s.weight * (s.weight < 0 ? 1.5 : 0.8);
      if (s.weight > 0) e.why.push([9, s.artist.name]);
    }
  }
  return [...acc.values()].filter((e) => e.score > 0).sort((a, b) => b.score - a.score || a.artist.id - b.artist.id)
    .map((e) => ({ artist: e.artist, score: e.score, because: e.why.sort((a, b) => b[0] - a[0]).slice(0, 2).map((w) => w[1]) }));
}

const cutAt = (low        ) => Math.min(...[" (", " [", " - ", " feat"].map((p) => low.indexOf(p)).filter((i) => i >= 0), low.length);
const clean = (s        ) => s.replace(/[^\p{Alphabetic}\p{N}]/gu, "");
/** Nur Buchstaben und Ziffern, Wörter durch genau ein Leerzeichen getrennt. */
const words = (s        ) => ` ${s.toLowerCase().split(/[^\p{Alphabetic}\p{N}]+/u).filter(Boolean).join(" ")} `;

/** „Song (Remix) - Edit“ und „Song“ gelten als derselbe Song. */
export function songKey(artist        , title        )         {
  const low = title.toLowerCase();
  return `${clean(artist.toLowerCase())}|${clean(low.slice(0, cutAt(low)))}`;
}
/** Hörbuch-Kapitel wie „Kapitel 2 - Nordsühne“ oder „Titel, Teil 14“. */
export const isChapter = (title        ) => / (kapitel|chapter|teil|folge) \d+ /.test(words(title));

const XMAS = ["christmas", "weihnacht", "xmas", "x-mas", "santa", "jingle", "snowman", "driving home for", "holy night", "mistletoe", "reindeer", "let it snow", "rudolph",
  "winter wonderland", "navidad", "sleigh", "holidays", "silent night", "stille nacht", "wonderful time of the year", "december", "bells", "noël", "advent", "grinch", "schneemann", "my only wish"];
export const isChristmas = (title        ) => XMAS.some((w) => title.toLowerCase().includes(w));

/** Ganze Wörter: „Ye“ sperrt nicht „Yeah Yeah Yeahs“. Im Titel zählen nur die Gäste. */
export function isBlocked(blocked          , artist        , title        )          {
  const low = title.toLowerCase(), a = words(artist), guests = words(low.slice(cutAt(low)));
  return blocked.map(words).some((b) => !!b.trim() && (a.includes(b) || guests.includes(b)));
}

export class Filter {
  ids = new Set        ();
  keys             ;
  blocked          ;
  constructor(known         , keys                  , blocked          ) {
    this.keys = new Set(keys);
    this.blocked = blocked;
    known.forEach((t) => this.add(t));
  }
  add(t       ) { this.ids.add(t.id); this.keys.add(songKey(t.artist, t.title)); }
  allows(t       ) {
    return !!t.preview && !this.ids.has(t.id) && !this.keys.has(songKey(t.artist, t.title)) && !isChapter(t.title) && !isChristmas(t.title) && !isChristmas(t.album) && !isBlocked(this.blocked, t.artist, t.title);
  }
}

/** Songs mit Vielleicht, die nach `gap` weiteren Swipes noch einmal drankommen. Nur einmal, und nicht, wenn sie schon in einer Playlist sind. */
export function secondChances(s       , gap = 50)          {
  const sorted = new Set(s.playlists.flatMap((p) => p.songs.map((x) => x.track.id)));
  return s.votes.slice(0, Math.max(0, s.votes.length - gap)).filter((v) => v.rating === "bit" && !v.first && !sorted.has(v.track.id) && !isBlocked(s.blocked, v.track.artist, v.track.title)).map((v) => v.track);
}

/** Android öffnet damit die Spotify-App. Fehlt sie, geht es im Browser weiter. */
export const spotifyApp = (url        ) => `intent://${url.replace("https://", "")}#Intent;scheme=https;package=com.spotify.music;S.browser_fallback_url=${encodeURIComponent(url)};end`;

/** Zufällige Reihenfolge, höheres Gewicht kommt eher zuerst. */
export const shuffle =    (list     , weight                             ) =>
  list.map((x, i) => [Math.log(Math.random() || 1e-12) / Math.max(1e-9, weight(x, i)), x]         ).sort((a, b) => b[0] - a[0]).map((p) => p[1]);

/** Jede Änderung ist ein kleiner Auftrag. Zweimal ausgeführt ändert er nichts mehr. */
                                   
                                                                                              
                                               
                                                               
                                                                                                                 
                                              
                                
                                              
                     

export function apply(s       , op    )       {
  const list = (id         ) => s.playlists.find((p) => p.id === id || (id != null && p.also?.includes(id)));
  const swiped = (ids          ) => ids.flatMap((id) => s.votes.find((v) => v.track.id === id) ?? []).map((v) => ({ track: v.track, weight: weightOf(v.rating) }));
  switch (op.do) {
    case "vote": {
      const place = op.again ? s.votes.findIndex((v) => v.track.id === op.track.id) : -1, old = s.votes[place];
      const track = old?.track ?? { ...op.track, preview: "" }, p = list(op.list); // Hörproben-Links laufen ab
      const first = old && (old.first ?? { place, at: old.at, cat: old.cat });
      if (p && (op.rating === "yes" || op.rating === "bit")) p.songs = [{ track, weight: weightOf(op.rating) }, ...p.songs.filter((x) => x.track.id !== track.id)];
      s.votes = [...s.votes.filter((v) => v.track.id !== track.id), { track, rating: op.rating, at: op.at, ...(p && { list: p.id }), ...(op.cat && { cat: op.cat }), ...(first && { first }) }];
      break;
    }
    case "undo": {
      const v = s.votes.find((x) => x.track.id === op.id), p = list(v?.list);
      if (!v || (op.again && !v.first)) break; // schon zurückgenommen
      if (p) p.songs = p.songs.filter((x) => x.track.id !== op.id);
      s.votes = s.votes.filter((x) => x !== v);
      if (v.first) { // zweite Chance: Das erste Vielleicht kommt an seinen alten Platz zurück.
        const { place, at, cat } = v.first; // nach Platz, denn umgezogene Swipes haben alle dieselbe Zeit
        s.votes.splice(place, 0, { track: v.track, rating: "bit", ...(at && { at }), ...(cat && { cat }) });
      }
      break;
    }
    case "create": {
      if (list(op.id)) break;
      // Zwei Geräte legen dieselbe Playlist an: eine daraus machen.
      const twin = s.playlists.find((p) => p.name.toLowerCase() === op.name.toLowerCase());
      if (!twin) { s.playlists.push({ id: op.id, name: op.name, songs: swiped(op.songs) }); break; }
      twin.also = [...(twin.also ?? []), op.id];
      twin.songs.push(...swiped(op.songs).filter((x) => !twin.songs.some((y) => y.track.id === x.track.id)));
      break;
    }
    case "add": { const p = list(op.id); if (p) p.songs = [...[...swiped(op.songs), ...(op.tracks ?? []).filter((t) => !s.votes.some((v) => v.track.id === t.id)).map((track) => ({ track, weight: 1 }))].filter((n) => !p.songs.some((x) => x.track.id === n.track.id)), ...p.songs]; break; }
    case "rename": { const p = list(op.id); if (p) p.name = op.name; break; }
    case "remove": {
      const p = list(op.id);
      if (p) p.songs = p.songs.filter((x) => !op.songs.includes(x.track.id));
      // Dafür gewischte Songs bleiben in Gewischt erhalten.
      for (const v of s.votes) if (v.list === op.id && op.songs.includes(v.track.id)) delete v.list;
      break;
    }
    case "delete": s.playlists = s.playlists.filter((p) => p.id !== op.id); for (const v of s.votes) if (v.list === op.id) delete v.list; break;
    case "block": s.blocked = [...s.blocked.filter((b) => b.toLowerCase() !== op.name.toLowerCase()), ...(op.on ? [op.name] : [])]; break;
    case "reset": s.votes = s.votes.filter((v) => (v.at ?? 0) > op.at); break; // Playlists bleiben
  }
}
