import qrcode from 'qrcode-generator';
/** An SVG path of the dark squares, or null if the text is too long for a QR code. */
export function qrPath(text: string): { size: number; d: string } | null {
  try {
    const q = qrcode(0, 'M');
    // the library reads one byte per character, so other scripts are turned into UTF-8 bytes first
    q.addData(Array.from(new TextEncoder().encode(text), (b) => String.fromCharCode(b)).join('')); q.make();
    const n = q.getModuleCount();
    let d = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x + 3} ${y + 3}h1v1h-1z`;
    return { size: n + 6, d };
  } catch { return null; }
}
