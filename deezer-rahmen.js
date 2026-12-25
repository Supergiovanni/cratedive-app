// Läuft in einem abgeschotteten Rahmen ohne Zugriff auf Schlüssel, Speicher oder Seite.
// Deezer antwortet nur mit einem Skript (JSONP). Genau deshalb darf es nur hier laufen.
"use strict";
addEventListener("message", (e) => {
  if (e.source !== parent || !Number.isInteger(e.data?.n)) return;
  const { n, path } = e.data, name = "antwort" + n, s = document.createElement("script");
  const done = (data) => { delete window[name]; s.remove(); parent.postMessage({ n, data }, "*"); };
  window[name] = done;
  s.onerror = () => done(null);
  s.src = "https://api.deezer.com/" + path + (path.includes("?") ? "&" : "?") + "output=jsonp&callback=" + name;
  document.head.append(s);
});
parent.postMessage({ bereit: true }, "*");
