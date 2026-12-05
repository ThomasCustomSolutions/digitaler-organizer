// Entwurf für den nächsten Changelog-Eintrag aus den Git-Commits seit der letzten Änderung an CHANGELOG.json.
// Aufruf: npm run changelog:entwurf            → zeigt den Entwurf
//         npm run changelog:entwurf -- --einfuegen [--patch]  → trägt ihn oben in CHANGELOG.json ein und setzt die Version in package.json
// Die Commit-Texte sind technisch: den Entwurf danach kürzen, für Nutzer formulieren und die englischen Texte ergänzen.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const file = new URL("../CHANGELOG.json", import.meta.url);
const pkgFile = new URL("../package.json", import.meta.url);
const log = JSON.parse(readFileSync(file, "utf8"));
const last = log.versions[0];

// Letzter Commit, der den Changelog geändert hat = Stand der letzten Version
const since = git("log", "-1", "--format=%H", "--", "CHANGELOG.json");
const range = since ? `${since}..HEAD` : "HEAD";
const subjects = git("log", "--no-merges", "--format=%s", range)
  .split("\n")
  .filter(Boolean)
  .reverse();
if (!subjects.length) {
  console.log(`Keine neuen Commits seit Version ${last.version}.`);
  process.exit(0);
}

const [maj, min, pat] = last.version.split(".").map(Number);
const version = process.argv.includes("--patch") ? `${maj}.${min}.${pat + 1}` : `${maj}.${min + 1}.0`;
// Lange Commit-Texte („Titel: Punkt, Punkt, …“) in einzelne Punkte zerlegen
const items = subjects.flatMap((s) => {
  const [, rest] = s.split(/:\s(.+)/s);
  return rest && rest.length > 80 ? rest.split(/,\s(?![^()]*\))/).map((p) => p.trim()) : [s];
});
const entry = {
  version,
  date: new Date().toISOString().slice(0, 10),
  title: { de: subjects[0].split(":")[0].slice(0, 60), en: "TODO" },
  items: items.map((de) => ({ de, en: "TODO" })),
};

if (process.argv.includes("--einfuegen")) {
  log.versions.unshift(entry);
  writeFileSync(file, JSON.stringify(log, null, 2) + "\n");
  const pkg = JSON.parse(readFileSync(pkgFile, "utf8"));
  pkg.version = version;
  writeFileSync(pkgFile, JSON.stringify(pkg, null, 2) + "\n");
  console.log(`Version ${version} als Entwurf eingetragen. Bitte Texte kürzen und „TODO“ (Englisch) ersetzen.`);
} else {
  console.log(JSON.stringify(entry, null, 2));
}
