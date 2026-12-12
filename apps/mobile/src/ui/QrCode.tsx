import QRCode from 'qrcode';
import { useMemo } from 'react';
import { View } from 'react-native';

/** Dark runs of one QR row, merged so a row is a few Views instead of one per module. */
export function qrRuns(text: string): { size: number; rows: { start: number; length: number }[][] } {
  const { size, data } = QRCode.create(text, { errorCorrectionLevel: 'M' }).modules;
  const rows: { start: number; length: number }[][] = [];
  for (let y = 0; y < size; y++) {
    const runs: { start: number; length: number }[] = [];
    for (let x = 0; x < size; x++) {
      if (!data[y * size + x]) continue;
      const last = runs[runs.length - 1];
      if (last && last.start + last.length === x) last.length += 1;
      else runs.push({ start: x, length: 1 });
    }
    rows.push(runs);
  }
  return { size, rows };
}

/** A scannable QR code drawn with plain Views (no native SVG module), on a white quiet zone. */
export function QrCode({ value, size = 240 }: { value: string; size?: number }) {
  const qr = useMemo(() => qrRuns(value), [value]);
  const cell = Math.floor(size / (qr.size + 8));
  const inner = cell * qr.size;
  return (
    <View accessibilityRole="image" style={{ backgroundColor: '#ffffff', padding: cell * 4, borderRadius: 16 }}>
      <View style={{ width: inner, height: inner }}>
        {qr.rows.map((runs, y) =>
          runs.map((r) => <View key={`${y}-${r.start}`} style={{ position: 'absolute', top: y * cell, left: r.start * cell, width: r.length * cell, height: cell, backgroundColor: '#000000' }} />),
        )}
      </View>
    </View>
  );
}
