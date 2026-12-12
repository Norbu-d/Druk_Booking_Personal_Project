import QRCode from 'qrcode';
import { qrRuns } from './QrCode';

describe('qrRuns', () => {
  it('covers exactly the dark modules of the QR matrix', () => {
    const value = 'v1.eyJiIjoiMDE5MzZiMmMifQ.signature-part';
    const { size, data } = QRCode.create(value, { errorCorrectionLevel: 'M' }).modules;
    const { size: runSize, rows } = qrRuns(value);
    expect(runSize).toBe(size);
    const painted = new Set<number>();
    rows.forEach((runs, y) => runs.forEach((r) => Array.from({ length: r.length }, (_, i) => painted.add(y * size + r.start + i))));
    const dark = [...data.keys()].filter((i) => data[i]);
    expect([...painted].sort((a, b) => a - b)).toEqual(dark);
    // Merging keeps the View count well below one per module.
    expect(rows.flat().length).toBeLessThan(dark.length / 1.5);
  });
});
