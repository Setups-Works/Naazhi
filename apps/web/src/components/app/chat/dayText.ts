/** A calendar day as people read it, in their own language: “Sat, 26 Dec 2026”. */
export const dayText = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
};
