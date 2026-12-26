import { LANG, LANGUAGES, setLanguage, tx } from "./sprache.js";
import { api } from "./dienst.js";
import { GENRES } from "./deezer.js";
import { spotifyApp } from "./kern.js";
import { openOps, repoName, signedIn, signIn, signOut, whenFailing } from "./speicher.js";
import * as spotifyLogin from "./spotify.js";
                                                                                             

                                                                                 
                                                     
                    
                                                                                                                                                                                                

const h =                                      (tag        , props                          = {}, ...kids                          )    => {
  const e = document.createElement(tag)     ;
  for (const [k, v] of Object.entries(props)) k in e ? ((e       )[k] = v) : e.setAttribute(k, String(v));
  e.append(...kids.filter((x) => x != null)                     );
  return e;
};
const body = document.body, wait = (ms        ) => new Promise((r) => setTimeout(r, ms));
const cssVar = (k        , v                 ) => body.style.setProperty(k, String(v));

/* ---------- Daten ---------- */
let data       = { votes: [], playlists: [], blocked: [] };
let toast = 0;
const complain = (e         ) => tell((e         ).message);
function tell(message        ) {
  document.querySelector(".fehler")?.remove();
  const box = h("div", { className: "fehler", role: "alert" }, message);
  body.append(box);
  clearTimeout(toast);
  toast = setTimeout(() => box.remove(), Math.max(6000, message.length * 70));
}
/** Ändert etwas und zeichnet die Ansicht neu. */
async function change(path        , send         )                   {
  try { data = await api      (path, send); return true; } catch (e) { complain(e); return false; }
}

/* ---------- Spotify ---------- */
let spotify          = { connected: false, history: false, client_id: "", known: 0, top: [], redirect: "", lists: {} };
/** Führt eine längere Aktion aus und sperrt den Knopf so lange. */
async function working(button             , label        , job                     ) {
  const old = button.textContent;
  (button                     ).disabled = true;
  button.textContent = label;
  try { await job(); } catch (e) { complain(e); spotify = await api         ("spotify").catch(() => spotify); }
  (button                     ).disabled = false;
  button.textContent = old;
}
async function syncSpotify() {
  spotify = await api         ("spotify/sync", {});
  stats = null;
  restart(queue.slice(0, 1));
  if (view === "einstellungen") draw.einstellungen();
}
const link = (href        , text        ) => h("a", { href, target: "_blank", rel: "noopener" }, text);
/** Kopiert, ohne den Wert zu zeigen. */
function copyButton(text        , label = tx("Kopieren")) {
  const b = h("button", { type: "button", onclick: async () => { try { await navigator.clipboard.writeText(text); b.textContent = tx("Kopiert"); setTimeout(() => (b.textContent = label), 2500); } catch { tell(tx("Kopieren hat der Browser nicht erlaubt.")); } } }, label);
  return b;
}
/** Der stündliche Zeitplan. Zugang und Client secret stehen nur hier im Arbeitsspeicher, bis die Seite zugeht. */
let timerAccess                                           = null;
function timerSettings()                {
  if (!spotify.connected) return [];
  const github = "https://github.com/" + repoName(), box = (...c       ) => h("div", { className: "zeitplan" }, ...c);
  const head = (note        ) => h("header", {}, h("h2", {}, tx("Hörverlauf")), h("p", {}, note));
  const agree = (label        , className        ) => { const b = h("button", { className, onclick: () => working(b, tx("Öffnet Spotify …"), async () => { location.href = (await api                 ("spotify/start", { client_id: spotify.client_id, timer: true })).url; }) }, label); return b; };
  if (timerAccess) {
    const row = (name        , value        ) => h("li", {}, h("code", {}, name), " ", copyButton(name, tx("Name kopieren")), " ", copyButton(value, tx("Wert kopieren")));
    return [box(head(tx("Fast fertig. GitHub braucht jetzt drei Werte.")),
      h("ol", { className: "schritte" },
        h("li", {}, tx("Öffne "), link(github + "/settings/secrets/actions/new", tx("Neues Secret bei GitHub")), tx(" dreimal und trag jedes Mal Namen und Wert ein:"),
          h("ul", { className: "werte" }, row("SPOTIFY_CLIENT_ID", spotify.client_id), row("SPOTIFY_CLIENT_SECRET", timerAccess.secret), row("SPOTIFY_REFRESH_TOKEN", timerAccess.token))),
        h("li", {}, tx("Gibt es die drei schon, ersetz nur SPOTIFY_REFRESH_TOKEN: "), link(github + "/settings/secrets/actions", tx("Alle Secrets")), "."),
        h("li", {}, tx("Starte ihn einmal selbst: "), link(github + "/actions/workflows/hoerverlauf.yml", tx("Hörverlauf")), tx(" → „Run workflow“. Ein grüner Haken heißt, es läuft.")))),
      h("div", { className: "reihe" }, h("button", { className: "haupttat", onclick: () => { timerAccess = null; draw.einstellungen(); } }, tx("Fertig")))];
  }
  if (spotify.timerCode) {
    const secret = h                  ("input", { type: "text", className: "geheim", maxLength: 40, placeholder: "Client secret", "aria-label": "Client secret", autocomplete: "off", spellcheck: false }), go = h("button", { className: "haupttat" }, tx("Weiter"));
    return [box(head(tx("Spotify hat zugestimmt. Mach innerhalb von zehn Minuten weiter.")),
      h("ol", { className: "schritte" },
        h("li", {}, tx("Öffne deine App im "), link("https://developer.spotify.com/dashboard/" + spotify.client_id, tx("Spotify-Dashboard")), tx(" und drück auf „View client secret“.")),
        h("li", {}, tx("Füg es hier ein. Es wird nirgends gespeichert."))),
      h("form", { onsubmit: (e       ) => { e.preventDefault(); void working(go, tx("Prüft …"), async () => { const { token } = await api                   ("spotify/timer", { secret: secret.value }); timerAccess = { secret: secret.value.trim(), token }; spotify = await api         ("spotify"); draw.einstellungen(); }); } }, secret, go))];
  }
  return spotify.timer
    ? [box(head(tx("Läuft. GitHub merkt sich jede Stunde, was du gehört hast. Nach 180 Tagen will Spotify eine neue Zustimmung.")), h("div", { className: "reihe" }, agree(tx("Zugang erneuern"), "still")))]
    : [box(head(tx("GitHub kann jede Stunde nachsehen, was du gehört hast, auch wenn dein PC und dein Handy aus sind. Sonst kennt die Statistik nur die letzten 50 Songs.")), h("div", { className: "reihe" }, agree(tx("Bei Spotify zustimmen"), "haupttat")))];
}
function spotifySettings()                {
  const head = (note        ) => h("header", {}, h("h2", {}, "Spotify"), h("p", {}, note));
  if (spotify.connected) {
    const again = h("button", { className: "haupttat", onclick: () => working(again, tx("Gleicht ab …"), async () => { await syncSpotify(); tell(tx("Abgeglichen.")); }) }, tx("Neu abgleichen"));
    const cut = h("button", { className: "still", onclick: () => working(cut, tx("Trennt …"), async () => { spotify = await api         ("spotify/disconnect", {}); stats = null; draw.einstellungen(); }) }, tx("Verbindung trennen"));
    return [head(spotify.known ? tx("Verbunden. {0} Songs, die du schon kennst, werden nicht mehr vorgeschlagen.", spotify.known.toLocaleString(LANG)) : tx("Verbunden, aber noch nicht abgeglichen.")),
      spotify.top.length ? h("p", { className: "leer" }, tx("Fließt in deine Vorschläge ein: ") + spotify.top.join(", ")) : null , h("div", { className: "reihe" }, again, cut)].filter(Boolean);
  }
  const id = h                  ("input", { type: "text", maxLength: 40, value: spotify.client_id, placeholder: "Client ID", "aria-label": "Client ID", autocomplete: "off", spellcheck: false });
  const go = h("button", { className: "haupttat" }, tx("Verbinden"));
  return [head(tx("Einmal einrichten, dann kennt die App deine Musik und legt Playlists direkt in Spotify an.")),
    h("ol", { className: "schritte" },
      h("li", {}, tx("Öffne das "), h("a", { href: "https://developer.spotify.com/dashboard", target: "_blank", rel: "noopener" }, tx("Spotify-Dashboard")), tx(", melde dich an und drück auf „Create app“. Name und Beschreibung sind egal.")),
      h("li", {}, tx("Trag bei „Redirect URIs“ genau das ein: "), h("code", {}, spotify.redirect), " ", copyButton(spotify.redirect)),
      h("li", {}, tx("Kreuz „Web API“ an und speicher.")),
      h("li", {}, tx("Kopier die „Client ID“ hierher. Das „Client secret“ brauchst du nicht."))),
    h("form", { onsubmit: (e       ) => { e.preventDefault(); void working(go, tx("Öffnet Spotify …"), async () => { location.href = (await api                 ("spotify/start", { client_id: id.value })).url; }); } }, id, go)];
}

/* ---------- Statistik ---------- */
                                                                                                                                                                   
                                                                          
                                                        
                                       
const SPANS                       = { heute: tx("Heute"), tage: tx("7 Tage"), woche: tx("Diese Woche") };
const RANGES                        = { short_term: tx("4 Wochen"), medium_term: tx("6 Monate"), long_term: tx("1 Jahr") };
const RATINGS                         = { yes: tx("Ja"), bit: tx("Vielleicht"), no: tx("Nein"), skip: tx("Ohne Wertung") };
let stats                                                              = null, statsAt = 0, books = false;
let plays                                                                           = null, playsAt = 0;
let side                         = "gehoert", heardSpan               = "heute", swipeSpan                 = "heute", day                = null, only                = null;
/** Entweder nur Musik oder nur Hörbücher, nie gemischt. */
const heard = (r       ) => { const f = (l         ) => l.filter((x) => !!x.spoken === books).slice(0, 50); return { artists: f(stats [r].artists), tracks: f(stats [r].tracks) }; };
const midnight = (t        , plus = 0) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + plus).getTime(); };
const startOf = (s      ) => midnight(Date.now(), s === "heute" ? 0 : s === "tage" ? -6 : -((new Date().getDay() + 6) % 7));
const say2 = (t        , o                            ) => new Date(t).toLocaleString(LANG, o);
const clock = (t        ) => say2(t, { hour: "2-digit", minute: "2-digit" });
const date = (t        ) => say2(t, { weekday: "short", day: "numeric", month: "numeric" });
function tally   (list     , key                  )                  {
  const m = new Map             ();
  for (const x of list) m.set(key(x), [...(m.get(key(x)) ?? []), x]);
  return [...m].sort((a, b) => b[1].length - a[1].length);
}
/** Häufigster Eintrag samt Anzahl, null bei Gleichstand an der Spitze. */
function most(list          )                          {
  const [a, b] = tally(list, (x) => x);
  return a && a[1].length > 1 && a[1].length !== b?.[1].length ? [a[0], a[1].length] : null;
}
function pills                  (all                   , now   , pick                ) {
  return h("div", { className: "kategorien" }, ...(Object.keys(all)       ).map((k) => h("button", { className: k === now ? "an" : "", "aria-pressed": String(k === now), onclick: () => pick(k) }, all[k])));
}
function upTo   (list     , first        , item                                  , className = "")                {
  const ol = h("ol", { className }, ...list.slice(0, first).map(item));
  const more = h("button", { className: "still", hidden: list.length <= first, onclick: () => { ol.append(...list.slice(first).map((x, i) => item(x, i + first))); more.remove(); } }, tx("Alle {0} zeigen", list.length));
  return [ol, more];
}
function picture(src               ) { return level() === "extrem" ? null : src ? h("img", { alt: "", loading: "lazy", src }) : h("span", { className: "ohne" }); }
function rank(title        , list         , older                 = null, empty = tx("Hier ist noch nichts."))              {
  const known = new Set(older?.map((x) => x.id));
  const item = (x       , i        ) => h("li", {}, h(x.url ? "a" : "span", x.url ? { href: x.url, target: "_blank", rel: "noopener", title: tx("In Spotify öffnen") } : {}, h("i", {}, String(i + 1)), picture(x.image),
    h("span", {}, h("b", {}, x.name), x.artists ? h("small", {}, x.artists.join(", ")) : null, older && !known.has(x.id) ? h("small", { className: "neu" }, tx("neu dabei")) : null), x.count ? h("strong", {}, x.count) : null));
  return h("div", { className: "rang" }, h("h3", {}, title), ...(list.length ? upTo(list, 10, item) : [h("p", { className: "leer" }, empty)]));
}
const numbers = (list                             ) => h("dl", { className: "zahlen" }, ...list.map(([n, what]) => h("div", {}, h("dt", {}, what), h("dd", {}, String(n)))));
/** Balken je Stunde (Heute) oder je Tag. Ein Tag lässt sich anklicken. */
function bars(times          , span      )              {
  const hours = span === "heute", start = startOf(span);
  const cols = Array.from({ length: hours ? 24 : 7 }, (_, i) => {
    const from = hours ? start + i * 36e5 : midnight(start, i), to = hours ? from + 36e5 : midnight(start, i + 1);
    return { from, n: times.filter((t) => t >= from && t < to).length, label: hours ? (i % 3 ? "" : String(i)) : say2(from, { weekday: "short" }), full: hours ? tx("{0} bis {1} Uhr", i, i + 1) : date(from) };
  });
  const top = Math.max(1, ...cols.map((c) => c.n));
  return h("div", { className: "balken" + (hours ? " stunden" : "") }, ...cols.map((c) => h(hours ? "div" : "button", { title: `${c.full}: ${c.n}`, className: day === c.from ? "an" : "", ...(hours ? {} : { "aria-pressed": String(day === c.from), "aria-label": `${c.full}: ${c.n}`, onclick: () => { day = day === c.from ? null : c.from; draw.gehoert(); } }) },
    h("b", {}, c.n ? String(c.n) : ""), h("i", { style: `height:${c.n ? Math.max(3, c.n / top * 84) : 1}px` }), h("small", {}, c.label))));
}
const inSpan = (t        , s      ) => day != null ? t >= day && t < midnight(day, 1) : t >= startOf(s);
const duration = (ms        ) => { const m = Math.round(ms / 6e4); return m < 60 ? tx("{0} Min", m) : tx("{0} Std {1} Min", Math.floor(m / 60), m % 60); };

/** Selbst Mitgezähltes: Heute, 7 Tage, Diese Woche. */
function counted(span      )                         {
  if (!spotify.history) {
    const go2 = h("button", { className: "haupttat", onclick: () => working(go2, tx("Öffnet Spotify …"), async () => { location.href = (await api                 ("spotify/start", { client_id: spotify.client_id })).url; }) }, tx("Hörverlauf erlauben"));
    return [h("p", { className: "hinweis" }, tx("Damit die App zählen kann, wie oft du was hörst, muss Spotify ihr noch den Hörverlauf freigeben. Dafür meldest du dich einmal neu an, eintragen musst du nichts.")), go2];
  }
  const all = plays .plays.filter((p) => !!p.spoken === books), at = (p      ) => Date.parse(p.at), list = all.filter((p) => inSpan(at(p), span)).reverse();
  const first = plays .plays[0], from = day ?? startOf(span), gap = plays .gaps.some(([, b]) => Date.parse(b) >= from);
  const notes = [plays .error ? plays .error + "." : "", first && Date.parse(first.at) > from ? tx("Gezählt wird seit {0}, {1} Uhr.", date(Date.parse(first.at)), clock(Date.parse(first.at))) : "", gap ? tx("Es kann etwas fehlen, weil die App länger aus war.") : ""].filter(Boolean).join(" ");
  const songs2 = tally(list, (p) => p.id).map(([, l]) => ({ ...l[0], count: `${l.length}×` }));
  const people = tally(list.flatMap((p) => p.artists.map((name) => ({ name, p }))), (x) => x.name).map(([name, l]) => ({ id: name, name, image: l[0].p.image, count: `${l.length}×` }));
  return [notes ? h("p", { className: "hinweis" }, notes) : null,
    numbers([[list.length, tx("Mal gehört")], [songs2.length, books ? tx("Kapitel") : tx("verschiedene Songs")], [people.length, books ? tx("Autoren") : tx("Künstler")], [duration(list.reduce((n, p) => n + p.ms, 0)), tx("höchstens, bei ganz gehörten Titeln")]]),
    bars(all.map(at), span),
    h("div", { className: "raenge" }, rank(books ? tx("Autoren") : tx("Künstler"), people), rank(books ? tx("Kapitel") : "Songs", songs2)),
    list.length ? h("div", { className: "rang" }, h("h3", {}, tx("Alles der Reihe nach")), ...upTo(list, 20, (p) => h("li", {}, h("a", { href: p.url ?? "", target: "_blank", rel: "noopener" }, h("time", {}, span === "heute" || day != null ? clock(at(p)) : `${date(at(p))} ${clock(at(p))}`), picture(p.image), h("span", {}, h("b", {}, p.name), h("small", {}, p.artists.join(", "))))), span === "heute" ? "verlauf" : "verlauf lang")) : null];
}
/** Spotifys eigene Rangliste: 4 Wochen, 6 Monate, 1 Jahr. Ohne Anzahl. */
function ranked(range       )                {
  const { artists, tracks } = heard(range), older = range === "long_term" ? null : heard("long_term");
  if (!artists.length && !tracks.length) return [h("p", { className: "hinweis" }, tx("Für diesen Zeitraum hat Spotify hier nichts."))];
  const who = books ? null : most(tracks.flatMap((t) => t.artists ?? [])), when = books ? null : most(tracks.flatMap((t) => t.year ? [String(Math.floor(t.year / 10) * 10)] : []));
  const facts = [tx("Rangliste von Spotify, eine Anzahl gibt es dafür nicht."), who ? tx("{0} ist mit {1} Songs am häufigsten vertreten.", who[0], who[1]) : "", when ? tx("{0} von {1} Songs sind aus den {2}ern.", when[1], tracks.length, when[0]) : ""].filter(Boolean).join(" ");
  return [h("p", { className: "hinweis" }, facts), h("div", { className: "raenge" }, rank(books ? tx("Autoren") : tx("Künstler"), artists, older?.artists), rank(books ? tx("Kapitel") : "Songs", tracks, older?.tracks))];
}
function swipes()                         {
  const span = swipeSpan, list = data.votes.filter((v) => span === "alles" || inSpan(v.at ?? 0, span)).reverse();
  const n = (r        , l = list) => l.filter((v) => v.rating === r).length, good = (l        ) => n("yes", l) + n("bit", l), rated = (l        ) => l.length - n("skip", l);
  const share = (l        ) => `${good(l)} von ${rated(l)}`;
  const people = tally(list.filter((v) => v.rating !== "skip"), (v) => v.track.artist);
  const show = ([name, l]                  , count        )        => ({ id: name, name, image: small(l[0].track.cover), count });
  const liked = people.filter(([, l]) => good(l)).sort((a, b) => good(b[1]) - good(a[1]) || a[1].length - b[1].length).map((p) => show(p, share(p[1])));
  const nope = people.filter(([, l]) => n("no", l) > good(l)).sort((a, b) => n("no", b[1]) - n("no", a[1])).map((p) => show(p, tx("{0}× Nein", n("no", p[1]))));
  const cats = tally(list.filter((v) => v.cat && v.rating !== "skip"), (v) => v.cat );
  const shown = only ? list.filter((v) => v.rating === only) : list;
  const time = (v      ) => !v.at ? "" : v.at === midnight(v.at) ? (span === "heute" ? "" : date(v.at)) : span === "heute" ? clock(v.at) : `${date(v.at)} ${clock(v.at)}`;
  const filter = pills({ alle: tx("Alle"), ...RATINGS }                                   , only ?? "alle", (k) => { only = k === "alle" ? null : k; draw.gehoert(); });
  return [numbers([[list.length, tx("gewischt")], [n("yes"), tx("Ja")], [n("bit"), tx("Vielleicht")], [n("no"), tx("Nein")], [n("skip"), tx("ohne Wertung")], [rated(list) ? Math.round(good(list) / rated(list) * 100) + " %" : "–", tx("Treffer (Ja oder Vielleicht)")]]),
    span === "alles" ? null : bars(data.votes.flatMap((v) => v.at && !(span === "heute" && v.at === midnight(v.at)) ? [v.at] : []), span),
    span === "heute" && list.some((v) => v.at === midnight(v.at )) ? h("p", { className: "hinweis" }, tx("{0} Songs von heute haben keine Uhrzeit und fehlen deshalb in den Balken.", list.filter((v) => v.at === midnight(v.at )).length)) : null,
    h("div", { className: "raenge" }, rank(tx("Kommt gut an"), liked, null, tx("Noch kein Ja oder Vielleicht.")), rank(tx("Eher nicht deins"), nope, null, tx("Noch kein klares Nein."))),
    cats.length ? h("div", { className: "rang" }, h("h3", {}, tx("Treffer je Rubrik")), numbers(cats.map(([c, l]) => [share(l), CATS[c] ?? tx("Selbst gewählt")]))) : null,
    h("div", { className: "rang" }, h("h3", {}, tx("Alles, was du gewischt hast")), filter, ...(shown.length ? upTo(shown, 20, (v) => h("li", {}, h("span", {}, h("time", {}, time(v)), picture(small(v.track.cover)), h("span", {}, h("b", {}, v.track.title), h("small", {}, v.track.artist)), h("strong", { className: "w-" + v.rating }, RATINGS[v.rating]))), span === "heute" ? "verlauf" : "verlauf lang") : [h("p", { className: "leer" }, tx("Hier ist nichts."))]))];
}
const small = (cover        ) => cover.replace("1000x1000", "250x250");

/* ---------- Leistung ---------- */
const LEVELS                                  = {
  voll: [tx("Volle Leistung"), tx("Ringe um die Platte schlagen mit dem Bass aus.")],
  mittel: [tx("Ausgewogen"), tx("Die Platte dreht sich, die Farbe wechselt weich. Keine Bass-Ringe.")],
  sparen: [tx("Sparsam"), tx("Die Platte steht still, nichts bewegt sich. Cover und Farben bleiben.")],
  extrem: [tx("Extrem sparen"), tx("Schwarzer Bildschirm, keine Bilder, keine Animationen. Nur Musik und Text.")],
};
const prefs = { logo: 1, ask: true, intro: false, wish: { genres: [], artists: [] }        , level: "mittel"         , bw: false, auto: true, volume: 0.5, ...JSON.parse(localStorage.getItem("einstellungen") ?? "{}") };
if (matchMedia("(pointer: coarse)").matches) prefs.volume = 1; // Handys haben eigene Lautstärketasten
const keep = () => localStorage.setItem("einstellungen", JSON.stringify(prefs));
let battery      = null, low = false;
const level = ()        => (prefs.auto && low && prefs.level !== "extrem" ? "sparen" : prefs.level);
function applyPrefs() {
  const d = document.documentElement.dataset;
  d.leistung = level();
  if (prefs.bw) d.sw = ""; else delete d.sw;
  keep();
  if (queue[0]) { void paint(queue[0]); void recolor(queue[0]); }
  startPulse();
}
(navigator       ).getBattery?.().then((b     ) => {
  battery = b;
  const check = () => { const l = !b.charging && b.level <= 0.2; if (l !== low) { low = l; applyPrefs(); if (view === "einstellungen") draw.einstellungen(); } };
  b.onlevelchange = b.onchargingchange = check;
  check();
});

/* ---------- Ton ---------- */
const audio = new Audio();
audio.crossOrigin = "anonymous";
let ctx                      = null, gain          , analyser              , playing                = null, retried = 0;
function setVolume(v        ) {
  prefs.volume = v;
  if (ctx) { audio.volume = 1; gain.gain.value = v; } else audio.volume = v;
}
/** Die Bass-Messung kostet Strom, daher nur bei voller Leistung. */
function measure() {
  if (!ctx && level() === "voll") {
    ctx = new AudioContext();
    analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.4;
    gain = ctx.createGain();
    ctx.createMediaElementSource(audio).connect(analyser).connect(gain).connect(ctx.destination);
    setVolume(prefs.volume);
  }
  void ctx?.resume();
}
function play(id        , url        ) {
  measure();
  playing = id;
  audio.src = url;
  audio.play().catch(() => {});
  status();
}
/** Die Links zu den Hörproben laufen nach einer Weile ab, dann einen frischen holen. */
async function playFresh(id        ) {
  try { const { url } = await api                 ("preview", { id }); if (!url) throw new Error(tx("Für diesen Song gibt es gerade keine Hörprobe")); play(id, url); } catch (e) { complain(e); }
}
audio.onerror = () => { if (playing != null && retried !== playing) { retried = playing; void playFresh(playing); } };
let running = false, pulse = 0, last = 0, quiet = 0, loud = 0;
const bins = new Uint8Array(5); // unterste Töne, etwa bis 900 Hz
function startPulse() { if (!running && level() === "voll") { running = true; requestAnimationFrame(beat); } }
/** Wie weit der Pegel zwischen leise und laut der letzten Sekunden liegt. So pulsiert es auch bei dauerhaft lauten Songs. */
function beatOf(l        ) {
  quiet += (l - quiet) * (l < quiet ? 0.5 : 0.015);
  loud += (l - loud) * (l > loud ? 0.5 : 0.015);
  return loud - quiet < 0.02 ? 0 : ((l - quiet) / Math.max(loud - quiet, 0.08)) ** 2 * 0.8;
}
function beat(now        ) {
  if (level() !== "voll" || (audio.paused && pulse < 0.005)) { running = false; pulse = 0; cssVar("--bass", 0); return; }
  requestAnimationFrame(beat);
  if (now - last < 32) return;
  last = now;
  let l = 0;
  if (ctx && !audio.paused) { analyser.getByteFrequencyData(bins); l = beatOf(bins.reduce((x, y) => x + y) / 5 / 255); }
  pulse += (l - pulse) * (l > pulse ? 0.6 : 0.2);
  cssVar("--bass", pulse.toFixed(3));
}

/* ---------- Farben ---------- */
/** Helligkeit, Buntheit und Farbton so, wie das Auge sie sieht (OKLCH). */
function lch(q     )      {
  const [r, g, b] = q.map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  const l = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0515 * b), m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b), s = Math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * b);
  const A = 1.978 * l - 2.4286 * m + 0.4506 * s, B = 0.0259 * l + 0.7828 * m - 0.8087 * s;
  return [0.2105 * l + 0.7936 * m - 0.0041 * s, Math.hypot(A, B), (Math.atan2(B, A) * 180 / Math.PI + 360) % 360];
}
/** Buntheit so weit senken, bis der Bildschirm die Farbe wirklich zeigen kann. Sonst wird Rot grell. */
function fit(L        , C        , H        )         {
  const x = Math.cos(H * Math.PI / 180), y = Math.sin(H * Math.PI / 180);
  for (; C > 0.01; C -= 0.004) {
    const a = C * x, b = C * y, l = (L + 0.3963 * a + 0.2158 * b) ** 3, m = (L - 0.1056 * a - 0.0639 * b) ** 3, s = (L - 0.0895 * a - 1.2915 * b) ** 3;
    const q = [4.0767 * l - 3.3077 * m + 0.231 * s, -1.2684 * l + 2.6098 * m - 0.3413 * s, -0.0042 * l - 0.7034 * m + 1.7076 * s];
    if (q.every((v) => v > 0.004 && v < 0.996)) break;
  }
  return C;
}
const images = new Map                                   ();
function image(t       ) {
  let p = images.get(t.cover);
  if (!p) {
    const i = new Image();
    i.crossOrigin = "anonymous";
    i.src = t.cover.replace("1000x1000", "500x500");
    p = i.decode().then(() => i);
    p.catch(() => images.delete(t.cover));
    images.set(t.cover, p);
    if (images.size > 8) images.delete(images.keys().next().value );
  }
  return p;
}
/** Kräftigste Farbe des Covers und eine zweite, die sich deutlich abhebt. */
function palette(img                  )             {
  const c = document.createElement("canvas"), x = c.getContext("2d", { willReadFrequently: true }) ;
  c.width = c.height = 32;
  x.drawImage(img, 0, 0, 32, 32);
  const d = x.getImageData(0, 0, 32, 32).data, found                                                   = {};
  for (let i = 0; i < d.length; i += 4) {
    const q = [d[i], d[i + 1], d[i + 2]], mx = Math.max(...q), sat = mx ? (mx - Math.min(...q)) / mx : 0;
    const e = (found[q.map((v) => v >> 5).join()] ??= { w: 0, n: 0, s: [0, 0, 0] });
    e.w += 0.015 + (sat > 0.25 && mx > 60 ? sat * sat * (mx / 255) * 1.5 : 0); e.n++; e.s = e.s.map((v, j) => v + q[j]);
  }
  const all = Object.values(found).sort((a, b) => b.w - a.w).map((e) => { const q = e.s.map((v) => v / e.n), m = (q[0] + q[1] + q[2]) / 3; return q.map((v) => Math.max(0, Math.min(255, m + (v - m) * 1.35))); });
  return [all[0], all.find((q) => Math.hypot(...q.map((v, i) => v - all[0][i])) > 110) ?? all[0]];
}
async function recolor(t       ) {
  if (level() === "extrem") return;
  const img = await image(t).catch(() => null);
  if (!img || queue[0] !== t) return;
  // Graue Cover bekommen Violett und Türkis, damit es nie trist wird.
  let [[, c, hue], [, c2, hue2]] = palette(img).map(lch);
  if (c < 0.035) { hue = 300; c = 0.12; }
  if (c2 < 0.035) { hue2 = (hue + 130) % 360; c2 = 0.12; }
  if (Math.abs(((hue2 - hue + 540) % 360) - 180) < 35) hue2 = (hue + 150) % 360;
  c = prefs.bw ? 0 : Math.min(0.17, Math.max(0.11, c * 1.15)); c2 = prefs.bw ? 0 : Math.min(0.17, Math.max(0.12, c2));
  // Gelb und Orange werden dunkel zu Schlamm, daher dort heller Grund mit dunkler Schrift.
  const light = !prefs.bw && hue > 48 && hue < 125, L = light ? (hue < 78 ? 0.75 : 0.83) : hue > 22 && hue <= 48 ? 0.45 : 0.39;
  const set = (k        , l        , ch        , u        ) => cssVar(k, `oklch(${l} ${(ch && fit(l, ch, u)).toFixed(3)} ${u.toFixed(0)})`);
  set("--grund", L, light ? Math.max(c, 0.14) : c, hue);
  set("--geraet", light ? L + 0.07 : L + 0.08, light ? 0.12 : c, hue);
  set("--schatten", light ? 0.52 : 0.2, light ? 0.1 : c * 0.6, hue);
  set("--tx", light ? 0.2 : 0.97, light ? 0.04 : 0.015, hue);
  set("--ak", light ? 0.42 : 0.86, light ? Math.max(c2, 0.14) : Math.min(c2, 0.14), hue2);
  set("--akt", light ? 0.97 : 0.2, 0.02, hue2);
}

/* ---------- Platte ---------- */
const OUT = 0.95, IN = 0.46;
async function wave(t       )                    {
  const buf = await new OfflineAudioContext(1, 1, 22050).decodeAudioData(await (await fetch(t.preview)).arrayBuffer());
  const d = buf.getChannelData(0), n = 5000, s = Math.floor(d.length / n);
  return Array.from({ length: n }, (_, i) => { let m = 0; for (let j = i * s; j < (i + 1) * s; j += 4) m = Math.max(m, Math.abs(d[j])); return m; });
}
/** Eine Platte ist ein fertiges Bild: Cover verwirbelt, Wellenform als Rille. */
async function press(t       , size        )                             {
  const plain = level() === "sparen", N = Math.min(plain ? 800 : 1500, Math.round(size * Math.min(devicePixelRatio, plain ? 1 : 1.5)));
  const c = document.createElement("canvas"), x = c.getContext("2d") , R = N / 2, bw = prefs.bw ? "grayscale(1) " : "";
  c.width = c.height = N;
  const [img, w] = await Promise.all([image(t), plain ? null : wave(t).catch(() => null)]);
  x.translate(R, R);
  x.beginPath(); x.arc(0, 0, R - 1, 0, 7); x.clip();
  x.filter = bw + "saturate(2) contrast(1.25) brightness(1.05)";
  const n = plain ? 14 : 40;
  for (let i = 0; i < n; i++) { x.globalAlpha = 1 / (i + 1); x.save(); x.rotate((i * 1.5) / n); const s = N * (1.02 + (i * 0.5) / n); x.drawImage(img, -s / 2, -s / 2, s, s); x.restore(); }
  x.filter = "none"; x.globalAlpha = 1;
  const g = x.createRadialGradient(0, 0, R * 0.4, 0, 0, R);
  for (const [p, f] of [[0, "#000d"], [0.15, "#0009"], [0.7, "#0007"], [0.93, "#000b"], [1, "#000f"]]                      ) g.addColorStop(p, f);
  x.fillStyle = g; x.fillRect(-R, -R, N, N);
  x.lineWidth = 1; x.strokeStyle = "#00000038";
  for (let r = IN * R; r < OUT * R; r += 3.2) { x.beginPath(); x.arc(0, 0, r, 0, 7); x.stroke(); }
  if (w) { // 30 Sekunden bei 33 1/3 sind 16,67 Umdrehungen
    const gap = ((OUT - IN) * R) / 16.67, at = (i        , o        )                   => { const p = i / w.length, a = p * 16.67 * Math.PI * 2, r = (OUT - (OUT - IN) * p) * R + o * gap * 0.4; return [Math.cos(a) * r, Math.sin(a) * r]; };
    x.beginPath(); for (let i = 0; i < w.length; i++) x.lineTo(...at(i, w[i])); for (let i = w.length - 1; i >= 0; i--) x.lineTo(...at(i, -w[i]));
    x.fillStyle = "#0008"; x.fill();
    x.strokeStyle = "#ffffff38"; x.lineWidth = 1; x.beginPath(); for (let i = 0; i < w.length; i++) x.lineTo(...at(i, w[i])); x.stroke();
  }
  const L = R * 0.4;
  x.beginPath(); x.arc(0, 0, L * 1.045, 0, 7); x.fillStyle = "#08070c"; x.fill();
  x.save(); x.beginPath(); x.arc(0, 0, L, 0, 7); x.clip(); x.filter = bw || "none"; x.drawImage(img, -L, -L, 2 * L, 2 * L); x.restore();
  x.beginPath(); x.arc(0, 0, R * 0.018, 0, 7); x.fillStyle = "#08070c"; x.fill();
  return c;
}
const ARM = `<svg class="strobo" viewBox="0 0 200 200"><circle cx="100" cy="100" r="95.6" pathLength="720"/><circle cx="100" cy="100" r="92.6" pathLength="576"/></svg>`;
const TONEARM = `<svg class="lager" viewBox="0 0 200 200"><circle cx="100" cy="100" r="96" class="l1"/><circle cx="100" cy="100" r="70" class="l2"/><circle cx="100" cy="100" r="69" class="l3"/><circle cx="100" cy="100" r="34" class="l1"/></svg>
<div class="arm"><svg viewBox="0 0 240 1000"><defs><linearGradient id="rohr"><stop stop-color="#8d8b93"/><stop offset=".3" stop-color="#fff"/><stop offset=".55" stop-color="#dcdae0"/><stop offset="1" stop-color="#77757e"/></linearGradient><linearGradient id="gew"><stop stop-color="#2c2a31"/><stop offset=".28" stop-color="#77747f"/><stop offset=".45" stop-color="#3a3840"/><stop offset="1" stop-color="#141317"/></linearGradient></defs>
<g class="armschatten"><rect x="124" y="-150" width="18" height="1010" rx="9"/><rect x="92" y="-196" width="76" height="104" rx="8"/><path d="M118 846h42l4 116q0 8-8 8h-34q-8 0-8-8z"/></g>
<rect x="111" y="-150" width="18" height="1010" rx="9" fill="url(#rohr)"/>
<rect x="82" y="-206" width="76" height="104" rx="8" fill="url(#gew)"/><rect x="82" y="-124" width="76" height="5" fill="#fff" opacity=".5"/>
<rect x="94" y="-30" width="52" height="60" rx="10" fill="#17161a"/><circle cx="120" cy="0" r="9" fill="#d9d7dd"/>
<path d="M99 836h42l5 118q0 8-8 8h-36q-8 0-8-8z" fill="#17161a"/><rect x="104" y="852" width="32" height="4" rx="2" fill="#fff" opacity=".35"/><rect class="nadel" x="106" y="938" width="28" height="13" rx="3"/></svg></div><div class="strich"><i></i></div>`;

/* ---------- Entdecken ---------- */
const CATS                         = { foryou: tx("Passt zu dir"), new: tx("Neu"), charts: "Charts", hidden: tx("Weniger bekannt"), wildcard: "Wildcard" };
const CSS_NAME                         = { yes: "ja", bit: "vielleicht", no: "nein", skip: "ohne" };
let view       = "entdecken", cat = "foryou", target                = null, queue          = [];
let busy = false, started = false, generation = 0, loading                       = null, card                     = null;

const deck = h("div", { className: "deck" }), text = h("div", { className: "text", "aria-live": "polite" }), context = h("div", { className: "kontext" }), cats = h("div", { className: "kategorien" });
const sleeve = h                  ("img", { className: "cover", alt: "", draggable: false, hidden: true });
deck.insertAdjacentHTML("beforeend", ARM);
deck.insertAdjacentHTML("beforeend", TONEARM);
const act = (r        , label        , key        ) => h("button", { className: CSS_NAME[r], onclick: () => decide(r) }, h("span", {}, label), h("kbd", {}, key));
const pauseButton = h("button", { className: "pause", onclick: toggle, "aria-label": tx("Abspielen") });
const volume = h("input", { type: "range", className: "fader", min: 0, max: 1, step: 0.01, value: prefs.volume, "aria-label": tx("Lautstärke"), title: tx("Lautstärke"), oninput: (e     ) => setVolume(Number(e.target.value)), onchange: keep });
const stage = h("div", { className: "buehne" }, act("bit", tx("Vielleicht"), "W"), h("div", { className: "stand" }, h("div", { className: "tisch" }, sleeve, h("div", { className: "geraet" }, deck, pauseButton, volume))),
  act("no", tx("Nein"), "A"), text, act("yes", tx("Ja"), "D"),
  h("div", { className: "werkzeug" }, h("button", { onclick: undo }, tx("Zurück"), h("kbd", {}, "Z")), h("button", { onclick: openInSpotify }, tx("In Spotify"), h("kbd", {}, "O")), h("button", { className: "ohne-wertung", onclick: () => decide("skip") }, tx("Ohne Wertung"), h("kbd", {}, "S"))));

function drawContext() {
  const now = target ?? (prefs.ask ? "frage" : "frei"), option = (value                 , label        ) => h("option", { value, selected: value === now }, label);
  const choice = h                   ("select", { onchange: () => {
    const v = choice.value;
    if (v === "frage" || v === "frei") { prefs.ask = v === "frage"; keep(); aim(null); drawContext(); } else aim(Number(v));
    choice.blur(); // sonst verstellen A, W, S und D die Auswahl
  } }, option("frage", tx("immer fragen")), option("frei", tx("nur Gewischt")),
    ...(data.playlists.length ? [h("optgroup", { label: tx("Nur dafür wischen, Vorschläge passend dazu") }, ...data.playlists.map((p) => option(p.id, `${p.name} (${p.songs.length})`)))] : []));
  const own = wishName(), kind = h                   ("select", { onchange: () => { if (kind.value === "choose") { kind.value = cat; return void chooser(); } cat = kind.value; restart(); } },
    ...Object.entries(CATS).map(([k, label]) => h("option", { value: k, selected: k === cat }, label)), own ? h("option", { value: "wish", selected: cat === "wish" }, own) : null, h("option", { value: "choose" }, tx("Selbst auswählen …")));
  context.replaceChildren(h("label", { className: "nur-handy" }, h("span", {}, tx("Vorschläge")), kind), h("label", {}, h("span", {}, tx("Ja kommt in")), choice));
  cats.replaceChildren(...Object.entries(CATS).map(([k, label]) => h("button", { className: k === cat ? "an" : "", "aria-pressed": k === cat, onclick: () => { cat = k; restart(); } }, label)),
    h("button", { className: cat === "wish" ? "an" : "", "aria-pressed": cat === "wish", onclick: chooser }, cat === "wish" ? own : tx("Selbst auswählen")));
}
function aim(id               ) { if (target !== id) { target = id; if (id != null && cat !== "wish") cat = "foryou"; restart(); } }
/** Kategorie oder Ziel gewechselt: alte Vorschläge verwerfen. */
function restart(keepSongs          = []) {
  closePick();
  generation++;
  loading = null;
  queue = keepSongs;
  drawContext();
  void show(started);
}
function fill()                {
  if (loading) return loading;
  const mine = generation;
  const job = api         ("next", { cat, list: target, exclude: queue, wish: prefs.wish })
    .then((tracks) => {
      if (mine !== generation) return;
      const have = new Set([...queue.map((t) => t.id), ...data.votes.map((v) => v.track.id)]);
      queue.push(...tracks.filter((t) => t.again ? !queue.some((q) => q.id === t.id) && !data.votes.some((v) => v.track.id === t.id && v.first) : !have.has(t.id)));
      if (level() !== "extrem" && queue[1]) image(queue[1]).catch(() => {});
    })
    .finally(() => { if (loading === job) loading = null; });
  return (loading = job);
}
function say(title        , detail = "", retry = false) {
  card?.remove(); card = null;
  sleeve.hidden = true;
  if (playing != null) { audio.pause(); playing = null; status(); }
  text.replaceChildren(h("h1", {}, title));
  if (detail) text.append(h("p", { className: "grund" }, detail));
  if (retry) text.append(h("button", { className: "nochmal", onclick: () => restart() }, tx("Nochmal versuchen")));
}
async function show(autoplay         ) {
  const mine = generation;
  if (!queue.length) {
    say(tx("Suche Songs …"));
    try { await fill(); } catch (e) { if (mine === generation) say(tx("Das hat nicht geklappt"), (e         ).message, true); return; }
    if (mine !== generation) return;
    if (!queue.length) return say(tx("Hier ist gerade nichts Neues"), tx("Probier eine andere Kategorie."), true);
  }
  const t = queue[0];
  card?.remove();
  card = h("div", { className: "karte vorn" }, h("div", { className: "platte" }));
  card.dataset.id = String(t.id);
  deck.append(card);
  text.replaceChildren(h("h1", {}, t.title), h("p", { className: "artist" }, t.artist, h("span", { className: "genre" }, t.genre ?? "")), h("p", { className: t.again ? "grund zweite" : "grund" }, t.reason));
  setTimeout(() => { if (queue[0] === t) void findGenre(t); }, 400); // wer schnell weiterwischt, spart die Anfrage
  cssVar("--zeit", 0);
  if (autoplay && view === "entdecken") play(t.id, t.preview); else status();
  void paint(t);
  void recolor(t);
  if (queue.length < 5) fill().catch(() => {});
}
async function paint(t       ) {
  const mine = card, plate = mine?.firstElementChild                           ;
  if (!mine || !plate || mine.dataset.id !== String(t.id)) return;
  if (level() === "extrem") { plate.replaceChildren(); delete plate.dataset.art; sleeve.removeAttribute("src"); return; }
  sleeve.src = t.cover.replace("1000x1000", "500x500");
  sleeve.hidden = false;
  const art = level() + prefs.bw;
  if (plate.dataset.art === art) return;
  const c = await press(t, deck.clientWidth || innerHeight * 0.56).catch(() => null);
  if (c && mine === card && art === level() + prefs.bw) { plate.dataset.art = art; plate.replaceChildren(c); }
}
const asking = new Map                         ();
async function findGenre(t       ) {
  if (t.genre === undefined) {
    if (!asking.has(t.id)) asking.set(t.id, api        ("genre", { id: t.id }).catch(() => ""));
    t.genre = await asking.get(t.id);
  }
  const at = text.querySelector(".genre");
  if (queue[0] === t && at) at.textContent = t.genre;
}

/* ---------- Kiste: in welche Playlist? ---------- */
                                                                                                   
let pick                                                         = null;
/** Wie gut passt der Song in diese Playlist? Name, gleiche Künstler, gleiches Genre. */
function fits(p          , t       )         {
  const same = p.songs.filter((s) => s.track.artist_id === t.artist_id).length, genre = p.songs.filter((s) => t.genre && s.track.genre === t.genre).length;
  return (t.genre && p.name.toLowerCase().includes(t.genre.toLowerCase()) ? 4 : 0) + Math.min(3, same) + (genre * 2) / (p.songs.length || 1);
}
/** Genres älterer Swipes, einmal nachgeschlagen */
const genres = new Map                ();
const withGenre = (t       )        => (t.genre ? t : { ...t, genre: genres.get(t.id) });
/** Wohin passt diese Auswahl am besten? Sonst wird das häufigste Genre als Name vorgeschlagen. */
function guess(list         )                                     {
  const all = list.map(withGenre), scored = data.playlists.filter((p) => !list.every((t) => p.songs.some((s) => s.track.id === t.id)))
    .map((p) => ({ p, n: all.reduce((n, t) => n + fits(p, t), 0) / (all.length || 1) })).sort((a, b) => b.n - a.n);
  const count = new Map                ();
  for (const t of all) if (t.genre) count.set(t.genre, (count.get(t.genre) ?? 0) + 1);
  return { best: scored[0]?.n >= 1 ? scored[0].p : undefined, genre: [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "" };
}
/** Ja, Nein und so weiter aus Tasten, Knöpfen und Wischen. Ja fragt bei Bedarf nach der Playlist. */
function decide(r        ) {
  if (r === "yes" && target == null && prefs.ask) return pick ? void choose(pick.at) : openPick();
  closePick();
  void vote(r);
}
function openPick() {
  const t = queue[0];
  if (!t || !card || busy || view !== "entdecken") return;
  const slots         = data.playlists.map((p) => ({ id: p.id, name: p.name, detail: songs(p.songs.length), cover: p.songs[0]?.track.cover }));
  if (t.genre && !data.playlists.some((p) => p.name.toLowerCase() === t.genre .toLowerCase())) slots.push({ id: null, name: t.genre, detail: tx("Neue Playlist"), fresh: true });
  slots.push({ id: null, name: tx("Nur Gewischt"), detail: tx("später einsortieren") });
  const score = data.playlists.map((p) => fits(p, t)), best = Math.max(0, ...score);
  const box = h("div", { className: "kiste", role: "dialog", "aria-label": tx("Playlist wählen") }, h("h2", {}, tx("Wohin damit?")),
    h("div", { className: "faecher" }, ...slots.map((s, i) => h("button", { onclick: () => void choose(i), onpointermove: () => mark(i) },
      h("span", { className: "huelle" }, s.cover ? h("img", { src: small(s.cover), alt: "" }) : h("i", {}, s.fresh ? "+" : "")), h("span", {}, h("b", {}, s.name), h("small", {}, s.detail)), h("kbd", {}, i < 9 ? String(i + 1) : "")))),
    h("p", {}, h("kbd", {}, "W"), h("kbd", {}, "S"), tx(" wählen "), h("kbd", {}, "D"), tx(" ablegen "), h("kbd", {}, "A"), tx(" doch nicht")),
    h("button", { className: "abbruch", onclick: closePick }, tx("Doch nicht")));
  pick = { box, slots, at: 0 };
  card.dataset.wartet = "";
  stage.append(box);
  mark(best ? score.indexOf(best) : slots.length - 1);
}
function mark(i        ) {
  if (!pick) return;
  pick.at = (i + pick.slots.length) % pick.slots.length;
  pick.box.querySelectorAll(".faecher button").forEach((b, k) => { b.classList.toggle("an", k === pick .at); if (k === pick .at) { b.setAttribute("aria-current", "true"); b.scrollIntoView({ block: "nearest" }); } else b.removeAttribute("aria-current"); });
}
function closePick() {
  if (!pick) return;
  const { box } = pick;
  pick = null;
  if (card) delete card.dataset.wartet;
  box.classList.add("zu");
  setTimeout(() => box.remove(), 380);
}
/** Die Platte fliegt in das gewählte Fach. */
async function choose(i        ) {
  if (!pick || !card || busy) return;
  mark(i);
  const slot = pick.slots[i], a = pick.box.querySelectorAll(".huelle")[i].getBoundingClientRect(), b = deck.getBoundingClientRect(), fly = card;
  let id = slot.id;
  if (slot.fresh) {
    if (!(await change("playlist", { do: "create", name: slot.name, songs: [] }))) return;
    id = data.playlists[data.playlists.length - 1].id;
  }
  fly.style.setProperty("--zx", a.x + a.width / 2 - b.x - b.width / 2 + "px");
  fly.style.setProperty("--zy", a.y + a.height / 2 - b.y - b.height / 2 + "px");
  fly.style.setProperty("--zs", String(a.width / b.width));
  // Eigene Ebene, damit die Platte über der Kiste fliegt und nicht dahinter verschwindet.
  const air = h("div", { className: "flug" });
  Object.assign(air.style, { left: b.x + "px", top: b.y + "px", width: b.width + "px" });
  air.style.setProperty("--d", b.width + "px");
  body.append(air);
  air.append(fly);
  fly.getBoundingClientRect(); // Startpunkt festhalten
  setTimeout(() => air.remove(), 600);
  closePick();
  await vote("yes", id, "kiste");
}
async function vote(rating        , list = target, way = CSS_NAME[rating]) {
  const t = queue[0];
  if (!t || !card || busy || view !== "entdecken") return;
  busy = true;
  started = true;
  try { data = await api      ("vote", { track: t, rating, ...(list != null && { list }), ...(target == null && { cat }) }); }
  catch (e) { complain(new Error(tx("Nicht gespeichert: ") + (e         ).message)); busy = false; return; }
  const old = card;
  old.dataset.weg = way;
  stage.dataset.treffer = CSS_NAME[rating];
  card = null;
  setTimeout(() => { old.remove(); delete stage.dataset.treffer; }, 420);
  if (queue[0] === t) queue.shift();
  // Neue Meinung soll schnell wirken: nur die nächsten zwei Songs behalten.
  if (rating !== "skip" && cat !== "charts" && cat !== "wildcard") queue.length = Math.min(queue.length, 2);
  busy = false;
  drawContext();
  await show(true);
}
async function undo() {
  if (busy || view !== "entdecken") return;
  closePick();
  busy = true;
  try {
    const r = await api                                                                               ("undo", {});
    if (r) {
      data = r.state;
      started = true;
      const list = !r.cat && data.playlists.some((p) => p.id === r.list) ? r.list : null; // mit Rubrik: frei gewischt, danach einsortiert
      if (list !== target) { target = list; restart([r.track]); } else { queue.unshift(r.track); drawContext(); void show(true); }
    }
  } catch (e) { complain(new Error(tx("Zurück ging nicht: ") + (e         ).message)); }
  busy = false;
}
function toggle() {
  const t = queue[0];
  if (t && playing !== t.id) { started = true; play(t.id, t.preview); }
  else if (audio.paused) { measure(); audio.play().catch(() => {}); } else audio.pause();
}
function status() {
  const on = !audio.paused && playing != null, here = on && playing === queue[0]?.id;
  body.classList.toggle("spielt", here);
  pauseButton.setAttribute("aria-label", here ? "Pause" : tx("Abspielen"));
  document.querySelectorAll             ("[data-play]").forEach((b) => (b.textContent = on && b.dataset.play === String(playing) ? tx("Stopp") : tx("Anhören")));
  if (on) startPulse();
}
audio.onplay = audio.onpause = audio.onended = status;
/** Am Handy verstummt die Musik beim Verlassen. Am PC darf sie hinter anderen Fenstern weiterlaufen. */
const leave = () => { if (document.hidden && matchMedia("(pointer: coarse)").matches) audio.pause(); };
addEventListener("visibilitychange", leave);
audio.addEventListener("play", leave);
let tick = 0;
audio.ontimeupdate = () => {
  if (playing !== queue[0]?.id || (level() === "extrem" && performance.now() - tick < 1000)) return;
  tick = performance.now();
  cssVar("--zeit", audio.currentTime / (audio.duration || 30));
};

/* ---------- Listen ---------- */
                                       
/** So viele Zeilen sind schon gebaut. Beim Scrollen kommen weitere dazu, sonst dauert das Öffnen bei vielen Swipes Sekunden. */
const ROWS = 60;
let rows = ROWS;
let sieve        = "alle", sieveList = 0; // Nummer der Playlist, 0 heißt egal
const inLists = () => new Set(data.playlists.flatMap((p) => p.songs.map((s) => s.track.id)));
/** Alles Gewischte, Neuestes zuerst. „offen“: gefällt, liegt aber noch in keiner Playlist. */
const swiped = () => { const sorted = inLists(), of = data.playlists.find((p) => p.id === sieveList)?.songs.map((s) => s.track.id); return data.votes.filter((v) => (!of || of.includes(v.track.id)) && (sieve === "alle" || (sieve === "offen" ? (v.rating === "yes" || v.rating === "bit") && !sorted.has(v.track.id) : v.rating === sieve))).reverse(); };
const picked = new Set        ();
let open                = null;
const row = (t       , note        , box                    , ...more               ) => h(box ? "label" : "div", { className: "zeile" }, box,
  level() === "extrem" ? null : h("img", { loading: "lazy", alt: "", src: t.cover.replace("1000x1000", "120x120") }),
  h("span", { className: "name" }, h("b", {}, t.title), h("small", {}, t.artist)), note ? h("em", {}, note) : null,
  h("button", { type: "button", "data-play": t.id, onclick: (e       ) => { e.preventDefault(); if (playing === t.id && !audio.paused) audio.pause(); else void playFresh(t.id); } }, tx("Anhören")), ...more);
const songs = (n        ) => (n === 1 ? "1 Song" : `${n} Songs`);

function newList() {
  const name = h                  ("input", { type: "text", maxLength: 80, placeholder: tx("Name der neuen Playlist"), "aria-label": tx("Name der neuen Playlist") });
  return h("form", { className: "neueliste", onsubmit: async (e       ) => {
    e.preventDefault();
    const n = name.value.trim();
    if (!n) return name.focus();
    if (!(await change("playlist", { do: "create", name: n, songs: [] }))) return;
    open = data.playlists.find((p) => p.name.toLowerCase() === n.toLowerCase())?.id ?? null;
    draw.playlists();
    if (open != null) adder(open);
  } }, name, h("button", { className: "haupttat" }, tx("Playlist erstellen")));
}
/** Fenster zum Füllen einer Playlist: Gewischtes, Vorschläge und die Suche über alle Songs. */
function adder(id        ) {
  const list = () => data.playlists.find((p) => p.id === id || p.also?.includes(id)), inside = (t       ) => !!list()?.songs.some((s) => s.track.id === t.id);
  const start = list();
  if (!start) return;
  const field = h                  ("input", { type: "search", maxLength: 80, placeholder: tx("Song oder Künstler suchen"), "aria-label": tx("Song oder Künstler suchen"), autocomplete: "off", spellcheck: false }), results = h("div", { className: "funde" });
  let ideas          = [], loading = false, turn = 0, timer = 0;
  const item = (t       ) => {
    const put = h("button", { type: "button", className: "wahl", onclick: async () => { const on = inside(t); if (await change("playlist", { do: on ? "remove" : "add", id, songs: [t.id], ...(!on && { tracks: [t] }) })) mark(); } });
    const mark = () => { const on = inside(t); put.setAttribute("aria-pressed", String(on)); put.textContent = on ? tx("Drin") : tx("Hinzufügen"); };
    mark();
    return h("li", {}, level() === "extrem" ? null : h("img", { alt: "", loading: "lazy", src: t.cover.replace("1000x1000", "120x120") }), h("span", {}, h("b", {}, t.title), h("small", {}, t.artist)),
      h("button", { type: "button", "data-play": t.id, onclick: () => { if (playing === t.id && !audio.paused) audio.pause(); else void playFresh(t.id); } }, tx("Anhören")), put);
  };
  const group = (title        , tracks         , ...more                        ) => [h("h3", {}, title), h("ul", {}, ...tracks.map(item)), ...more];
  const mine = () => data.votes.filter((v) => v.rating === "yes" || v.rating === "bit").map((v) => v.track).reverse();
  const more = async () => {
    if (loading) return;
    loading = true; plain();
    const p = list();
    try { ideas.push(...(await api         ("next", { cat: "foryou", list: p?.songs.length ? p.id : null, exclude: ideas, wish: prefs.wish })).filter((t) => !t.again && !ideas.some((x) => x.id === t.id))); } catch (e) { complain(e); }
    loading = false;
    if (box.isConnected && !field.value.trim()) plain();
  };
  const fresh = mine().filter((t) => !inside(t)).map((t) => ({ t, n: fits(start, withGenre(t)) })).sort((a, b) => b.n - a.n).slice(0, 12).map((x) => x.t);
  const plain = () => { results.replaceChildren(...[...(fresh.length ? group(tx("Aus Gewischt"), fresh) : []), ...group(tx("Vorschläge"), ideas, h("button", { type: "button", className: "still", disabled: loading, onclick: more }, loading ? tx("Suche Songs …") : tx("Mehr Vorschläge")))]); status(); };
  field.addEventListener("input", () => {
    clearTimeout(timer);
    const q = field.value.trim(), me = ++turn;
    if (!q) return plain();
    timer = setTimeout(async () => {
      const words = q.toLowerCase().split(/\s+/), own = mine().filter((t) => words.every((w) => (t.title + " " + t.artist).toLowerCase().includes(w))).slice(0, 8);
      const found = (await api         ("tracks/search", { q }).catch((e) => { complain(e); return []           ; })).filter((t) => !own.some((x) => x.id === t.id));
      if (me !== turn) return;
      results.replaceChildren(...[...(own.length ? group(tx("Aus Gewischt"), own) : []), ...(found.length ? group(tx("Alle Songs"), found) : own.length ? [] : [h("p", {}, tx("Nichts gefunden."))])]);
      results.scrollTop = 0;
      status();
    }, 300);
  });
  const box = h                   ("dialog", { className: "fenster fuellen", "aria-label": tx("Songs hinzufügen"), onclose: () => { box.remove(); draw.playlists(); } },
    h("div", { className: "kopf" }, h("h2", {}, start.name), h("button", { type: "button", className: "haupttat", onclick: () => box.close() }, tx("Fertig"))), field, results);
  body.append(box);
  box.showModal();
  void more();
}

const draw                           = {
  entdecken() { drawContext(); if (queue[0]) { void paint(queue[0]); void recolor(queue[0]); } status(); },
  gewischt() {
    const list = swiped(), ids = new Set(list.map((v) => v.track.id));
    for (const id of picked) if (!ids.has(id)) picked.delete(id);
    if (!data.votes.length) return views.gewischt.replaceChildren(h("header", {}, h("h2", {}, tx("Gewischt"))), h("p", { className: "leer" }, tx("Noch leer. Alles, was du wischst, landet hier.")));
    const chosen = () => list.filter((v) => picked.has(v.track.id)).map((v) => v.track.id);
    const send = async (what        , id         ) => { if (await change("playlist", { ...what, songs: chosen() })) { picked.clear(); open = id ?? data.playlists[data.playlists.length - 1].id; go("playlists"); } };
    const name = h                  ("input", { type: "text", maxLength: 80, placeholder: tx("Name der neuen Playlist"), "aria-label": tx("Name der neuen Playlist") });
    const count = h("strong"), all = h("button", { type: "button", onclick: () => { if (picked.size === list.length) picked.clear(); else list.forEach((v) => picked.add(v.track.id)); draw.gewischt(); } });
    // Die passende Playlist steht schon als großer Knopf da, der Rest in der Liste daneben.
    let best                      , typed = false;
    const target1 = h("button", { type: "button", onclick: () => { if (best) void send({ do: "add", id: best.id }, best.id); } });
    const others = h                   ("select", { className: "sprachwahl", "aria-label": tx("Andere Playlist …"), onchange: () => { const id = Number(others.value); if (id) void send({ do: "add", id }, id); } });
    const make = h("button", {}, tx("Playlist erstellen"));
    name.addEventListener("input", () => { typed = true; });
    const suggest = () => {
      const tracks = list.filter((v) => picked.has(v.track.id)).map((v) => v.track), g = guess(tracks);
      best = g.best;
      target1.hidden = !best;
      target1.className = "haupttat";
      target1.textContent = best ? tx("Zu ") + best.name : "";
      make.className = best ? "" : "haupttat";
      if (!typed) name.value = best || data.playlists.some((p) => p.name.toLowerCase() === g.genre.toLowerCase()) ? "" : g.genre;
      const rest = data.playlists.filter((p) => p !== best);
      others.hidden = !rest.length;
      others.replaceChildren(h("option", { value: 0 }, tx("Andere Playlist …")), ...rest.map((p) => h("option", { value: p.id }, p.name)));
      return tracks;
    };
    const look = async () => {
      const open = suggest().filter((t) => !t.genre && !genres.has(t.id)).slice(0, 8);
      if (!open.length) return;
      await Promise.all(open.map(async (t) => genres.set(t.id, await api        ("genre", { id: t.id }).catch(() => ""))));
      if (bar.isConnected) suggest();
    };
    const bar = h("form", { className: "auswahl", onsubmit: (e       ) => { e.preventDefault(); const n = name.value.trim(); if (!n) return name.focus(); void send({ do: "create", name: n }); } },
      count, target1, others, name, make);
    const where = new Map                  ();
    for (const p of data.playlists) for (const x of p.songs) where.set(x.track.id, [...(where.get(x.track.id) ?? []), "in " + p.name]);
    const item = ({ track: t, rating }      ) => row(t, [RATINGS[rating], ...(where.get(t.id) ?? [])].filter(Boolean).join(", "), h("input", { type: "checkbox", checked: picked.has(t.id), "aria-label": t.title, onchange: (e     ) => { if (e.target.checked) picked.add(t.id); else picked.delete(t.id); refresh(); } }));
    const scroller = h("div", { className: "liste", onscroll: () => {
      if (rows >= list.length || scroller.scrollTop + scroller.clientHeight * 2 < scroller.scrollHeight) return;
      scroller.append(...list.slice(rows, rows += ROWS).map(item));
      status();
    } }, ...list.slice(0, rows).map(item));
    const byList = h                   ("select", { className: "sprachwahl", "aria-label": tx("Nach Playlist filtern"), onchange: () => { sieveList = Number(byList.value); if (sieve === "offen") sieve = "alle"; picked.clear(); rows = ROWS; draw.gewischt(); } },
      h("option", { value: 0 }, tx("Alle Playlists")), ...data.playlists.map((p) => h("option", { value: p.id, selected: p.id === sieveList }, p.name)));
    const refresh = () => { if (picked.size) void look(); bar.classList.toggle("da", picked.size > 0); count.textContent = tx("{0} ausgewählt", picked.size); all.textContent = picked.size === list.length ? tx("Keine auswählen") : tx("Alle auswählen"); };
    views.gewischt.replaceChildren(...[h("header", {}, h("h2", {}, tx("Gewischt")), h("p", {}, tx("{0}. Hak an, was zusammengehört.", songs(list.length))), list.length ? all : null),
      h("div", { className: "leiste" }, pills({ alle: tx("Alle"), offen: tx("Noch einsortieren"), ...RATINGS }                         , sieve, (k) => { sieve = k; if (k === "offen") sieveList = 0; picked.clear(); rows = ROWS; draw.gewischt(); }), byList),
      list.length ? null  : h("p", { className: "leer" }, tx("Hier ist nichts.")),
      scroller, bar].filter(Boolean));
    refresh();
    status();
  },
  gehoert() {
    const v = views.gehoert, old = v.querySelector(".blatt")?.scrollTop ?? 0, own = heardSpan in SPANS;
    const sides = pills({ gehoert: tx("Gehört"), geswipet: tx("Gewischt") }, side, (k) => { side = k; day = null; draw.gehoert(); });
    const show = (tabs                    , ...body                        ) => {
      const sheet = h("div", { className: "blatt" }, ...body);
      v.replaceChildren(...[h("header", {}, h("h2", {}, tx("Statistik")), sides), tabs && h("div", { className: "leiste" }, tabs, swap), sheet].filter((x)                   => !!x));
      sheet.scrollTop = old;
    };
    const swap = h("button", { hidden: side !== "gehoert" || (own ? !spotify.history : !spotify.connected), className: "still", onclick: () => { books = !books; draw.gehoert(); } }, books ? tx("Musik zeigen") : tx("Hörbücher zeigen"));
    if (side === "geswipet") return show(pills({ ...SPANS, alles: tx("Alles") }, swipeSpan, (k) => { swipeSpan = k; day = null; draw.gehoert(); }), ...swipes());
    if (!spotify.connected && !spotify.history) return show(null, h("p", { className: "hinweis" }, tx("Hier siehst du, was du in Spotify hörst.")), h("button", { className: "haupttat", onclick: () => go("einstellungen") }, tx("Mit Spotify verbinden")));
    const tabs = pills({ ...SPANS, ...RANGES }, heardSpan, (k) => { heardSpan = k; day = null; draw.gehoert(); });
    const load = async (job                     , text        ) => {
      show(tabs, h("p", { className: "hinweis" }, text));
      const was = heardSpan;
      const still = () => view === "gehoert" && side === "gehoert" && heardSpan === was;
      try { await job(); if (still()) draw.gehoert(); }
      catch (e) { if (still()) show(tabs, h("p", { className: "hinweis" }, (e         ).message), h("button", { className: "haupttat", onclick: () => draw.gehoert() }, tx("Nochmal versuchen"))); }
    };
    if (own) {
      if (spotify.history && (!plays || Date.now() - playsAt > 9e4)) return void load(async () => { plays = await api("spotify/plays"); playsAt = Date.now(); }, tx("Fragt Spotify …"));
      return show(tabs, ...counted(heardSpan        ));
    }
    if (!spotify.connected) return show(tabs, h("p", { className: "hinweis" }, tx("Für diese Ranglisten muss Spotify auf diesem Gerät verbunden sein.")), h("button", { className: "haupttat", onclick: () => go("einstellungen") }, tx("Mit Spotify verbinden")));
    if (!stats || Date.now() - statsAt > 36e5) return void load(async () => { stats = await api("spotify/stats"); statsAt = Date.now(); }, tx("Fragt Spotify und sortiert Hörbücher aus. Beim ersten Mal dauert das etwas …"));
    show(tabs, ...ranked(heardSpan         ));
  },
  playlists() {
    const v = views.playlists, p = data.playlists.find((x) => x.id === open);
    v.classList.toggle("offen", !!p);
    if (!p) return v.replaceChildren(h("header", {}, h("h2", {}, "Playlists"), h("p", {}, tx("Bau dir Playlists aus gewischten Songs, Vorschlägen und allem, was du suchst."))), newList(),
      h("div", { className: "kacheln" }, ...data.playlists.map((x) => h("button", { className: "kachel", onclick: () => { open = x.id; draw.playlists(); } },
        level() === "extrem" ? null : h("span", { className: "stapel" }, ...x.songs.slice(0, 4).map((s) => h("img", { alt: "", src: s.track.cover.replace("1000x1000", "250x250") }))), h("b", {}, x.name), h("small", {}, songs(x.songs.length))))));
    const edit = async (what        ) => { if (await change("playlist", { id: p.id, ...what })) draw.playlists(); };
    const title = h("h2", {}, p.name);
    const rename = h("button", { onclick: () => {
      const f = h                  ("input", { type: "text", maxLength: 80, value: p.name, "aria-label": tx("Name der Playlist") });
      const form = h("form", { onsubmit: (e       ) => { e.preventDefault(); void edit({ do: "rename", name: f.value }); } }, f, h("button", { className: "haupttat" }, tx("Speichern")));
      title.replaceWith(form); rename.remove(); f.select();
    } }, tx("Umbenennen"));
    const send = spotify.connected && p.songs.length ? h("button", { onclick: () => working(send , tx("Überträgt …"), async () => {
      const r = await api                                                        ("spotify/export", { id: p.id });
      spotify = await api         ("spotify");
      draw.playlists();
      tell((r.created ? tx("„{0}“ ist jetzt in Spotify, mit {1}.", p.name, songs(r.added)) : r.added ? tx("{0} in Spotify ergänzt.", songs(r.added)) : tx("In Spotify ist schon alles drin.")) + (r.missing.length ? tx(" Nicht gefunden: {0}.", r.missing.join(", ")) : ""));
    }) }, spotify.lists[p.id] ? tx("In Spotify ergänzen") : tx("In Spotify anlegen")) : null;
    const remove = h("button", { className: "loeschen", onclick: () => {
      if (!remove.dataset.sure) { remove.dataset.sure = "1"; remove.textContent = tx("„{0}“ mit {1} wirklich löschen? Nochmal drücken.", p.name, songs(p.songs.length)); return; }
      open = null;
      if (target === p.id) aim(null);
      void edit({ do: "delete" });
    } }, tx("Playlist löschen"));
    v.replaceChildren(h("header", {}, h("button", { onclick: () => { open = null; draw.playlists(); } }, tx("Alle Playlists")), title, h("p", {}, songs(p.songs.length)), rename, send,
      p.songs.length ? h("button", { className: "haupttat", onclick: () => { aim(p.id); go("entdecken"); } }, tx("Dafür wischen")) : null,
      h("button", { className: "haupttat", onclick: () => adder(p.id) }, tx("Songs hinzufügen"))),
      h("div", { className: "liste" }, ...p.songs.map((s) => row(s.track, s.weight < 1 ? tx("vielleicht") : "", null, h("button", { onclick: () => edit({ do: "remove", songs: [s.track.id] }) }, tx("Entfernen")))), remove));
    status();
  },
  einstellungen() {
    const v = views.einstellungen, f = h                  ("input", { type: "text", maxLength: 80, placeholder: tx("Künstler eingeben"), "aria-label": tx("Künstler sperren") });
    const toggleBox = (key               , title        , detail        ) => h("label", { className: "schalter" }, h("input", { type: "checkbox", checked: prefs[key], onchange: (e     ) => { prefs[key] = e.target.checked; applyPrefs(); draw.einstellungen(); } }), h("span", {}, h("b", {}, title), h("small", {}, detail)));
    const block = async (name        , on         ) => { if (await change("block", { name, on })) { restart(queue.slice(0, 1).filter((t) => !on || !t.artist.toLowerCase().includes(name.toLowerCase()))); draw.einstellungen(); if (on) views.einstellungen.querySelector                  ("input[type=text]") .focus(); } };
    v.replaceChildren(...[h("header", {}, h("h2", {}, tx("Leistung")), h("p", {}, low && prefs.auto ? tx("Akku ist niedrig, gerade läuft Sparsam.") : "")),
      h("div", { className: "stufen" }, ...(Object.keys(LEVELS)           ).map((k) => h("label", {}, h("input", { type: "radio", name: "leistung", checked: prefs.level === k, onchange: () => { prefs.level = k; applyPrefs(); } }), h("span", {}, h("b", {}, LEVELS[k][0]), h("small", {}, LEVELS[k][1]))))),
      toggleBox("bw", tx("Schwarz-Weiß"), tx("Lässt sich mit jeder Stufe kombinieren.")),
      battery ? toggleBox("auto", tx("Bei wenig Akku automatisch sparen"), tx("Ab 20 Prozent ohne Ladekabel schaltet die App auf Sparsam.")) : null,
      h("header", {}, h("h2", {}, "Sprache / Language")), languagePicker(),
      h("header", {}, h("h2", {}, "Logo"), h("p", {}, tx("Gilt für dieses Gerät. Auf dem Startbildschirm siehst du es sicher nach dem Neuinstallieren."))), logoPicker(),
      ...spotifySettings(),
      ...timerSettings(),
      h("header", {}, h("h2", {}, tx("Gesperrte Künstler")), h("p", {}, tx("Diese Künstler werden dir nie vorgeschlagen."))),
      h("form", { onsubmit: (e       ) => { e.preventDefault(); if (f.value.trim()) void block(f.value.trim(), true); } }, f, h("button", { className: "haupttat" }, tx("Sperren"))),
      data.blocked.length ? h("ul", {}, ...data.blocked.map((n) => h("li", {}, h("b", {}, n), h("button", { onclick: () => block(n, false) }, tx("Freigeben"))))) : h("p", { className: "leer" }, tx("Gerade ist niemand gesperrt.")),
      ...accountSettings(),
    ].filter((x)                   => !!x));
  },
};
/** Zurücksetzen und Abmelden. Beides fragt mit einem zweiten Druck nach. */
function accountSettings()                {
  const twice = (label        , sure        , job                     ) => {
    const b = h                   ("button", { className: "still", onclick: () => { if (b.dataset.sure) return void job(); b.dataset.sure = "1"; b.textContent = sure; } }, label);
    return b;
  };
  const reset = twice(tx("Alle Swipes zurücksetzen"), tx("Wirklich alle {0} zurücksetzen? Nochmal drücken.", songs(data.votes.length)), () => working(reset, tx("Sichert und setzt zurück …"), async () => {
    data = await api      ("reset");
    picked.clear();
    restart();
    draw.einstellungen();
    tell(tx("Zurückgesetzt. Der alte Stand liegt im Ordner „sicherung“ in deinem privaten Projekt."));
  }));
  const out = twice(tx("Auf diesem Gerät abmelden"), openOps() ? tx("Es ist noch nicht alles gespeichert. Trotzdem abmelden?") : tx("Wirklich abmelden? Nochmal drücken."), async () => { signOut(); location.reload(); });
  return [h("header", {}, h("h2", {}, "Swipes"), h("p", {}, tx("Playlists und Hörverlauf bleiben beim Zurücksetzen erhalten. Vorher wird gesichert."))), h("div", { className: "reihe" }, reset),
    h("header", {}, h("h2", {}, tx("Gerät")), h("p", {}, tx("Deine Daten liegen in {0}. Beim Abmelden werden Schlüssel und Kopien hier gelöscht.", repoName()))), h("div", { className: "reihe" }, out, h("button", { className: "still", onclick: () => { go("entdecken"); intro(); } }, tx("Einführung zeigen")))];
}
/** Leere Vorlage für den privaten Speicher, zum Beispiel "Supergiovanni/cratedive-vorlage". Bleibt leer, bis es sie öffentlich gibt. */
const TEMPLATE = "";
/** Alles, was man vor dem ersten Öffnen bei GitHub braucht, mit vorausgefüllten Seiten. */
function firstSteps(repo                  ) {
  const [from, name] = TEMPLATE.split("/"), store = "https://github.com/new?" + new URLSearchParams({ name: "cratedive-data", visibility: "private", ...(TEMPLATE && { template_owner: from, template_name: name }) });
  const key = link("", tx("Schlüssel anlegen"))                     ;
  const aim = () => { key.href = "https://github.com/settings/personal-access-tokens/new?" + new URLSearchParams({ name: "Cratedive " + (matchMedia("(pointer: coarse)").matches ? tx("Handy") : "PC"), expires_in: "90", contents: "write", ...(/^[\w.-]+\/./.test(repo.value) && { target_name: repo.value.split("/")[0] }) }); };
  repo.addEventListener("input", aim);
  aim();
  return h("details", {}, h("summary", {}, tx("Neu hier? So richtest du es ein")),
    h("ol", { className: "schritte" },
      h("li", {}, link(store, tx("Privaten Speicher anlegen")), tx(". Es ist schon alles ausgefüllt. Lass „Private“ stehen und drück auf „Create repository“.")),
      h("li", {}, key, tx(". Wähl „Only select repositories“ und dort nur „cratedive-data“. Dann ganz unten „Generate token“.")),
      h("li", {}, tx("Kopier den Schlüssel und füg ihn hier unten ein. GitHub zeigt ihn nur einmal.")),
      h("li", {}, tx("Will der Browser ihn als Passwort speichern, lehn ab."))),
    h("p", {}, tx("Schon eingerichtet und der Schlüssel ist nach 90 Tagen abgelaufen? Dann reichen Schritt 2 und 3.")));
}
/** Logo: Bild im Browser-Tab und auf dem Startbildschirm. */
const LOGOS                                   = { 1: ["icon.svg", tx("Plattenspieler")], 2: ["logo-2.svg", tx("Fliegende Platte")], 3: ["logo-3.svg", tx("Rillen und Balken")] };
function applyLogo() {
  const n = prefs.logo in LOGOS ? prefs.logo : 1;
  document.querySelector                 ("link[rel=icon]") .href = LOGOS[n][0];
  // Steht absichtlich nicht in index.html: Beim Installieren nimmt Chrome sonst das zuerst gemeldete Logo.
  document.querySelector("link[rel=manifest]")?.remove();
  document.head.append(h("link", { rel: "manifest", href: n === 1 ? "manifest.webmanifest" : `manifest-${n}.webmanifest` }));
}
applyLogo();
const logoPicker = () => h("div", { className: "logos" }, ...Object.entries(LOGOS).map(([n, [src, name]]) =>
  h("label", {}, h("input", { type: "radio", name: "logo", checked: prefs.logo === Number(n), onchange: () => { prefs.logo = Number(n); keep(); applyLogo(); } }), h("img", { src, alt: "" }), h("span", {}, name))));
const languagePicker = () => {
  const s = h                   ("select", { className: "sprachwahl", "aria-label": "Sprache / Language", onchange: () => setLanguage(s.value) }, ...Object.entries(LANGUAGES).map(([k, name]) => h("option", { value: k, selected: k === LANG }, name)));
  return s;
};
/** Erster Start auf einem Gerät: nach dem Schlüssel fragen. */
function welcome() {
  const owner = location.hostname.endsWith(".github.io") ? location.hostname.split(".")[0] : "";
  const repo = h                  ("input", { type: "text", value: owner && owner + "/cratedive-data", placeholder: tx("dein-name/cratedive-data"), "aria-label": tx("Privates Projekt"), autocomplete: "off", spellcheck: false });
  const key = h                  ("input", { type: "text", className: "geheim", placeholder: "github_pat_…", "aria-label": tx("Schlüssel"), autocomplete: "off", spellcheck: false });
  const go = h("button", { className: "haupttat" }, tx("Öffnen")), problem = h("p", { className: "hinweis", role: "alert" });
  body.replaceChildren(h("main", {}, h("section", { className: "willkommen" }, languagePicker(), h("h1", {}, "Cratedive"), h("p", {}, tx("Diese Seite ist leer, bis du dein privates GitHub-Projekt aufschließt. Der Schlüssel bleibt auf diesem Gerät.")), firstSteps(repo),
    h("form", { onsubmit: async (e       ) => { e.preventDefault(); (go                     ).disabled = true; problem.textContent = tx("Prüft …"); try { await signIn(repo.value, key.value); location.reload(); } catch (x) { problem.textContent = (x         ).message + "."; (go                     ).disabled = false; } } },
      h("label", {}, tx("Privates Projekt"), repo), h("label", {}, tx("Schlüssel"), key), go), problem)));
}

/* ---------- Seitenaufbau ---------- */
document.documentElement.lang = LANG;
const views                            = {
  entdecken: h("section", { className: "entdecken" }, h("header", {}, context, cats), stage),
  gewischt: h("section", { className: "gewischt" }), gehoert: h("section", { className: "gehoert" }), playlists: h("section", { className: "playlists" }), einstellungen: h("section", { className: "sperren" }),
};
const NAV                       = { entdecken: tx("Entdecken"), gewischt: tx("Gewischt"), gehoert: tx("Statistik"), playlists: "Playlists", einstellungen: tx("Einstellungen") };
/** Nur unten am Handy sichtbar, dort steht das Menü in Daumennähe. */
const ICONS                       = {
  entdecken: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/><path d="M12 6.5A5.5 5.5 0 0 1 17.5 12"/>',
  gewischt: '<path d="M4 6.5l1.8 1.8L9 5M4 13.5l1.8 1.8L9 12M12.5 7H20M12.5 14H20M12.5 20H20M5 20h2"/>',
  gehoert: '<path d="M5 20v-7M12 20V4M19 20v-10"/>',
  playlists: '<rect x="4" y="9" width="16" height="11" rx="2"/><path d="M6 5.8h12M8 2.8h8"/>',
  einstellungen: '<path d="M4 7h8M18 7h2M4 17h2M12 17h8"/><circle cx="15" cy="7" r="2.7"/><circle cx="9" cy="17" r="2.7"/>',
};
const nav = h("nav", { className: "haupt" }, ...(Object.keys(NAV)          ).map((k) => h("button", { "data-view": k, onclick: () => { open = null; go(k); } }, NAV[k])));
nav.querySelectorAll("button").forEach((b) => b.insertAdjacentHTML("afterbegin", `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[b.dataset.view        ]}</svg>`));
body.append(nav, h("main", {}, ...Object.values(views)));
function go(v      ) {
  if (v !== "entdecken") closePick();
  if (v !== view) rows = ROWS;
  view = v;
  body.dataset.view = v;
  for (const [k, e] of Object.entries(views)) e.hidden = k !== v;
  nav.querySelectorAll("button").forEach((b) => b.setAttribute("aria-current", b.dataset.view === v ? "page" : "false"));
  draw[v]();
}

/** Öffnet den laufenden Song in Spotify und hält die Hörprobe an. */
let opening = false;
async function openInSpotify() {
  const t = queue[0];
  if (!t || opening) return;
  opening = true;
  if (!audio.paused) toggle();
  try {
    const { url } = await api                 ("spotify/link", { track: t });
    if (/Android/.test(navigator.userAgent)) { location.href = spotifyApp(url); opening = false; return; }
    const page = window.open(url, "_blank");
    if (page) page.opener = null; else tell(tx("Der Browser hat das neue Fenster blockiert."));
  } catch (e) { complain(e); }
  opening = false;
}

/* ---------- Selbst auswählen ---------- */
/** Kurzer Name der Auswahl, zum Beispiel „Rap, Drake + 2“. */
function wishName()         {
  const all = [...prefs.wish.genres.map((id) => GENRES.find(([k]) => k === id)?.[1] ?? ""), ...prefs.wish.artists.map((a) => a.name)];
  return all.slice(0, 2).join(", ") + (all.length > 2 ? ` + ${all.length - 2}` : "");
}
function chooser() {
  const genres = new Set(prefs.wish.genres), artists = new Map(prefs.wish.artists.map((a) => [a.id, a]));
  const chip = (label        , on         , detail        , tap            ) => h("button", { type: "button", className: "wahl", "aria-pressed": on, onclick: tap }, label, detail ? h("small", {}, detail) : null);
  const genreRow = h("div", { className: "auswahlreihe" }), artistRow = h("div", { className: "auswahlreihe" }), start = h                   ("button", { type: "button", className: "haupttat" }, tx("Los"));
  const field = h                  ("input", { type: "search", maxLength: 80, placeholder: tx("Künstler suchen"), "aria-label": tx("Künstler suchen"), autocomplete: "off", spellcheck: false });
  let offers           = [], mine           = [], timer = 0, turn = 0;
  const fans = (n        ) => (n >= 1e6 ? (n / 1e6).toLocaleString(LANG, { maximumFractionDigits: 1 }) + tx(" Mio. Fans") : n >= 1000 ? Math.round(n / 1000) + tx(" Tsd. Fans") : n ? n + tx(" Fans") : "");
  const paintChips = () => {
    genreRow.replaceChildren(...GENRES.map(([id, name]) => chip(name, genres.has(id), "", () => { if (!genres.delete(id)) genres.add(id); paintChips(); })));
    const list = [...artists.values(), ...offers.filter((a) => !artists.has(a.id))];
    artistRow.replaceChildren(...list.map((a) => chip(a.name, artists.has(a.id), field.value.trim() && !artists.has(a.id) ? fans(a.nb_fan) : "", () => { if (!artists.delete(a.id)) artists.set(a.id, a); paintChips(); })));
    if (!list.length && field.value.trim()) artistRow.append(h("p", {}, tx("Nichts gefunden.")));
    start.disabled = !genres.size && !artists.size;
  };
  const upward = () => { if (matchMedia("(pointer: coarse)").matches) field.scrollIntoView({ block: "start" }); }; // sonst liegen die Treffer unter der Tastatur
  field.addEventListener("focus", () => setTimeout(upward, 300));
  field.addEventListener("input", () => {
    clearTimeout(timer);
    const q = field.value.trim(), me = ++turn;
    if (!q) { offers = mine; return paintChips(); }
    timer = setTimeout(async () => { const found = await api          ("artists/search", { q }).catch((e) => { complain(e); return []            ; }); if (me === turn) { offers = found; paintChips(); upward(); } }, 250);
  });
  const box = h                   ("dialog", { className: "fenster auswaehlen", "aria-label": tx("Selbst auswählen"), onclose: () => box.remove() },
    h("h2", {}, tx("Was willst du hören?")), h("p", {}, tx("Du bekommst Songs von allem, was du antippst. Was du schon kennst, bleibt draußen.")),
    h("h3", {}, "Genres"), genreRow, h("h3", {}, tx("Künstler")), field, artistRow,
    h("div", { className: "unten" }, h("button", { type: "button", className: "still", onclick: () => box.close() }, tx("Abbrechen")), start));
  start.onclick = () => { prefs.wish = { genres: [...genres], artists: [...artists.values()] }; keep(); cat = "wish"; box.close(); restart(); };
  body.append(box);
  paintChips();
  box.showModal();
  void api          ("artists/mine").then((a) => { mine = a; if (!field.value.trim()) { offers = a; paintChips(); } });
}

/* ---------- Einführung ---------- */
function intro() {
  const way = (area        , name        , key        , text        ) => h("li", { className: area }, h("b", {}, name, h("kbd", {}, key)), h("span", {}, text));
  const box = h                   ("dialog", { className: "fenster einfuehrung", "aria-label": tx("Einführung"), onclose: () => { box.remove(); prefs.intro = true; keep(); } },
    h("h2", {}, tx("Wisch die Platte")),
    h("ul", {}, way("hoch", tx("Vielleicht"), "W", tx("kommt später nochmal")), way("links", tx("Nein"), "A", tx("weniger davon")), h("li", { className: "scheibe", "aria-hidden": "true" }), way("rechts", tx("Ja"), "D", tx("ab in eine Playlist")), way("runter", tx("Ohne Wertung"), "S", tx("zählt nicht"))),
    h("p", {}, tx("Tipp auf die Platte, um die Musik anzuhalten.")),
    h("button", { className: "haupttat", onclick: () => box.close() }, tx("Los geht’s")));
  body.append(box);
  box.showModal();
}

/* ---------- Wischen und Tasten ---------- */
// Der Daumen macht Bögen. Darum zählt die Richtung, in die es losgeht, nicht der Endpunkt.
let from                                                                             = null;
function pull(e              ) {
  const f = from , x = e.clientX - f.x, y = e.clientY - f.y, far = Math.hypot(x, y);
  if (f.side === undefined && far >= 16) f.side = Math.abs(x) > Math.abs(y);
  const side = f.side ?? Math.abs(x) > Math.abs(y), way = side ? x : y;
  const r         = side ? (way > 0 ? "yes" : "no") : way < 0 ? "bit" : "skip";
  const quick = e.timeStamp - f.at < 260 && Math.abs(way) >= 40; // kurzer Schwung reicht
  return { dx: side ? x : 0, dy: side ? 0 : y, r, p: Math.min(1, Math.abs(way) / Math.min(130, deck.clientWidth * 0.28)), far, quick };
}
function setPull(x = 0, y = 0, p = 0, r                = null) {
  const s = stage.style;
  s.setProperty("--dx", x + "px"); s.setProperty("--dy", y + "px"); s.setProperty("--zug", String(p));
  if (r) stage.dataset.zug = CSS_NAME[r]; else delete stage.dataset.zug;
}
stage.addEventListener("pointerdown", (e) => {
  const on = e.target           , inside = deck.contains(on);
  // Mit dem Finger darf man überall auf der Seite ansetzen, mit der Maus nur auf der Platte.
  if (e.button || busy || !e.isPrimary || on.closest("button,input") || (!inside && e.pointerType === "mouse")) return;
  if (pick) return closePick();
  from = { x: e.clientX, y: e.clientY, at: e.timeStamp, deck: inside }; deck.setPointerCapture(e.pointerId); stage.classList.add("zieht"); });
deck.addEventListener("pointermove", (e) => { if (from) { const q = pull(e); setPull(q.dx, q.dy, q.p, q.r); } });
const drop = (e              , ok         ) => {
  if (!from) return;
  const q = pull(e), inside = from.deck;
  from = null;
  stage.classList.remove("zieht");
  if (ok && (q.p >= 1 || q.quick)) decide(q.r); else if (ok && inside && q.far < (e.pointerType === "mouse" ? 6 : 16)) toggle(); // Finger wackeln
  setPull();
};
deck.addEventListener("pointerup", (e) => drop(e, true));
deck.addEventListener("pointercancel", (e) => drop(e, false));
const KEYS                         = { ArrowRight: "yes", KeyD: "yes", ArrowLeft: "no", KeyA: "no", ArrowUp: "bit", KeyW: "bit", ArrowDown: "skip", KeyS: "skip" };
addEventListener("keydown", (e) => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || view !== "entdecken" || document.querySelector("dialog[open]")) return;
  const range = (e.target               ).matches("input");
  if ((e.target               ).matches("select")) return;
  if (pick) {
    const r = KEYS[e.code], n = Number(e.key);
    if (r === "yes" || e.code === "Enter") void choose(pick.at);
    else if (r === "no" || e.code === "Escape") closePick();
    else if (r) mark(pick.at + (r === "bit" ? -1 : 1));
    else if (n >= 1 && n <= pick.slots.length) void choose(n - 1);
    else if (e.code === "Space") toggle();
    else return;
    return e.preventDefault();
  }
  if (KEYS[e.code] && !(range && e.code.startsWith("Arrow"))) { e.preventDefault(); decide(KEYS[e.code]); }
  else if (e.code === "Space") { e.preventDefault(); toggle(); }
  else if (e.key.toLowerCase() === "z") void undo();
  else if (e.key.toLowerCase() === "o") void openInSpotify();
});

setPull();
setVolume(prefs.volume);
applyPrefs();
go("entdecken");
say(tx("Suche Songs …"));
whenFailing(complain);
/** Beim Start (`first`) werden Fehler gemeldet, zum Beispiel ein abgelaufener Schlüssel. */
async function refresh(first = false) {
  if (!first && (busy || pick || document.querySelector("dialog[open]") || (document.activeElement                      )?.matches("input,select"))) return;
  try {
    const old = JSON.stringify(data), now = await api      ("pull");
    if (busy || pick || JSON.stringify(now) === old) return;
    data = now;
    // Schon auf dem anderen Gerät gewischt: hier nicht nochmal zeigen.
    const done = new Map(data.votes.map((v) => [v.track.id, v]));
    queue = queue.filter((t, i) => !i || (t.again ? !done.get(t.id)?.first : !done.has(t.id)));
    if (target != null && !data.playlists.some((p) => p.id === target)) aim(data.playlists.find((p) => p.also?.includes(target ))?.id ?? null);
    if (view === "entdecken") drawContext();
    else { const at = views[view].querySelector(".liste")?.scrollTop ?? 0; draw[view](); views[view].querySelector(".liste")?.scrollTo(0, at); }
  } catch (e) { if (first) throw e; /* sonst beim nächsten Mal */ }
}
async function boot() {
  // Mit dem Stand von diesem Gerät sofort loslegen, GitHub wird nebenbei gefragt.
  const copy = await api             ("local");
  if (copy) { data = copy; spotify = await api         ("spotify"); restart(); }
  await Promise.all([copy ? refresh(true) : api      ("pull").then((d) => { data = d; }), spotifyLogin.start()]);
  const back = await spotifyLogin.comeBack();
  spotify = await api         ("spotify");
  if (!copy) restart();
  if (!back && !data.votes.length && !prefs.intro) intro();
  if (!back) return;
  go("einstellungen");
  document.querySelector(back === "zeitplan" ? ".zeitplan" : ".schritte, .reihe")?.scrollIntoView({ block: "center" });
  if (back === "zeitplan") return;
  if (back !== "ok") return tell(back);
  tell(tx("Verbunden. Ich lese jetzt, welche Songs du schon kennst …"));
  try { await syncSpotify(); tell(tx("Fertig. {0} bekannte Songs werden nicht mehr vorgeschlagen.", spotify.known.toLocaleString(LANG))); } catch (e) { complain(e); }
}
// Fremde Seiten dürfen Cratedive nicht unsichtbar einbetten und Klicks abfangen.
if (top !== self) body.replaceChildren();
else if (!signedIn()) welcome();
else {
  boot().catch((e) => { generation++; say(tx("Das hat nicht geklappt"), e.message, true); body.append(h("button", { className: "haupttat neu-anmelden", onclick: () => { signOut(); location.reload(); } }, tx("Neuen Schlüssel eintragen"))); });
  // Zurück am Gerät: holen, was inzwischen woanders gewischt wurde.
  let away = 0;
  addEventListener("visibilitychange", async () => {
    if (document.hidden) { away = Date.now(); return; }
    if (Date.now() - away > 5000) void refresh();
  });
  addEventListener("online", () => void refresh());
  setInterval(() => { if (!document.hidden) void refresh(); }, 15_000); // beide Geräte gleichzeitig offen
}
