/**
 * Utilidad para combinar clases CSS (estilo cn de shadcn).
 */
export function cn(...inputs) {
  return inputs
    .flat()
    .filter(Boolean)
    .map((x) => {
      if (typeof x === "object" && x !== null && !(x instanceof String)) {
        return Object.entries(x)
          .filter(([, v]) => v)
          .map(([k]) => k)
          .join(" ");
      }
      return String(x ?? "");
    })
    .join(" ")
    .trim();
}
