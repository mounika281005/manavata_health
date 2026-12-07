import { normalizeLocationName } from "@/lib/location-utils";

export function similarHealthCentreNames(left: string, right: string): boolean {
  const a = normalizeLocationName(left);
  const b = normalizeLocationName(right);
  if (a === b || a.length < 5 || b.length < 5) return false;
  const allowedDistance = Math.max(1, Math.floor(Math.min(a.length, b.length) * 0.12));
  if (Math.abs(a.length - b.length) > allowedDistance) return false;
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  let current = new Array<number>(b.length + 1);
  for (let row = 1; row <= a.length; row += 1) {
    current[0] = row;
    for (let column = 1; column <= b.length; column += 1) current[column] = Math.min(current[column - 1] + 1, previous[column] + 1, previous[column - 1] + (a[row - 1] === b[column - 1] ? 0 : 1));
    [previous, current] = [current, previous];
  }
  return previous[b.length] <= allowedDistance;
}
