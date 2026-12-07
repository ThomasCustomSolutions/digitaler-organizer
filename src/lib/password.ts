/** Gut lesbares Zufallspasswort ohne verwechselbare Zeichen (l, 1, O, 0). Läuft im Browser und auf dem Server. */
export function generatePassword(length = 12) {
  const chars = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint32Array(length));
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}
