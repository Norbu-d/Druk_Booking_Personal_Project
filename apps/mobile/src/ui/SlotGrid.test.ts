import type { Schedule } from '@druk/shared';
import { groupSlots } from './SlotGrid';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));

describe('groupSlots', () => {
  it('groups by court name, slots in start order', () => {
    const slot = (id: string, resourceName: string, startTime: string) => ({ id, resourceName, startTime }) as Schedule;
    const grouped = groupSlots([slot('b9', 'Court B', '2027-01-10T03:00:00Z'), slot('a7', 'Court A', '2027-01-10T01:00:00Z'), slot('b6', 'Court B', '2027-01-10T00:00:00Z')]);
    expect(grouped.map((g) => [g.court, g.slots.map((s) => s.id)])).toEqual([
      ['Court A', ['a7']],
      ['Court B', ['b6', 'b9']],
    ]);
  });
});
