// QR code as one SVG path, drawn from the uqr module matrix (no network, no canvas).
import { encode } from "uqr";

export function qrMatrix(text: string): boolean[][] {
  return encode(text, { ecc: "M", border: 0 }).data;
}

/** Path of dark modules for a QR of `size` px placed at (x, y), quiet zone not included. */
export function qrPath(text: string, x: number, y: number, size: number): string {
  const m = qrMatrix(text);
  const cell = size / m.length;
  const parts: string[] = [];
  m.forEach((row, j) =>
    row.forEach((dark, i) => {
      if (dark) parts.push(`M${(x + i * cell).toFixed(2)} ${(y + j * cell).toFixed(2)}h${cell.toFixed(2)}v${cell.toFixed(2)}h-${cell.toFixed(2)}z`);
    }),
  );
  return parts.join("");
}
