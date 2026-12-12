import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { lastMonths } from '../lib/time';
import { MonthlyChart, niceMax } from './MonthlyChart';

afterEach(cleanup);

const points = [
  { month: '2026-11', value: 920_000, details: [{ label: 'Sales', value: 1_000_000 }] },
  { month: '2026-12', value: 450_000, details: [{ label: 'Sales', value: 500_000 }] },
];

describe('MonthlyChart', () => {
  it('rounds the axis to clean numbers', () => {
    expect(niceMax(920_000)).toBe(1_000_000);
    expect(niceMax(130_000)).toBe(200_000);
    expect(niceMax(0)).toBe(10_000);
  });

  it('labels only the latest month, explains a column on focus and lists every month in the table', () => {
    render(<MonthlyChart title="Your earnings" points={points} currency="BTN" />);
    // Cap label on the latest month only (each value also appears once in the table view).
    expect(screen.getAllByText('Nu 4,500')).toHaveLength(2);
    expect(screen.getAllByText('Nu 9,200')).toHaveLength(1);
    fireEvent.focus(screen.getByRole('button', { name: 'November 2026: Nu 9,200' }));
    const tip = screen.getByRole('tooltip');
    expect(tip).toHaveTextContent('November 2026');
    expect(tip).toHaveTextContent('Nu 10,000');
    const rows = within(screen.getByRole('table', { hidden: true })).getAllByRole('row', { hidden: true });
    expect(rows).toHaveLength(3);
  });

  it('counts months back in the venue zone, oldest first', () => {
    expect(lastMonths('Asia/Thimphu', 3, new Date('2027-01-31T19:00:00Z'))).toEqual(['2026-12', '2027-01', '2027-02']);
    expect(lastMonths('Asia/Thimphu', 2, new Date('2027-01-10T00:00:00Z'))).toEqual(['2026-12', '2027-01']);
  });
});
