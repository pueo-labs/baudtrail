// A second implementation of the class code, written for the tests so that the game and
// LABCALC are checked against something other than each other.

export const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

const digits = (value, count) => Array.from({ length: count }, (_, i) => Math.floor(value / 31 ** i) % 31);

export function makeClassCode({ seed, role, mode, score, copy }) {
  const data = [...digits(seed * 9 + (role - 1) * 3 + (mode - 1), 4), ...digits(score * 101 + copy, 5)];
  const check = data.reduce((sum, d, i) => sum + d * (i + 1), 0) % 31;
  const text = [...data, check].map((d) => ALPHABET[d]).join("");
  return `${text.slice(0, 4)}-${text.slice(4, 9)}-${text.slice(9)}`;
}
