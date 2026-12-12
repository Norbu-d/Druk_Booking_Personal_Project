/* global __ENV */
/**
 * k6 load test: many customers try to hold the SAME seat at the same moment. Exactly one may win.
 *
 * Needs a local API with sample data and rate limits off (20 logins from one IP would be throttled):
 *   pnpm --filter @druk/api build && SEED_SAMPLE_DATA=true node apps/api/dist/scripts/seed.js
 *   RATE_LIMIT_ENABLED=false pnpm --filter @druk/api start
 *   k6 run apps/api/test/load/seat-contention.js            (BASE_URL defaults to http://localhost:3000)
 * Without installing k6 (Git Bash): MSYS_NO_PATHCONV=1 docker run --rm -i -e BASE_URL=http://host.docker.internal:3000 grafana/k6 run - < apps/api/test/load/seat-contention.js
 * Never point this at Railway: it books real rows and the sample accounts do not exist there.
 */
import { check, fail } from 'k6';
import exec from 'k6/execution';
import http from 'k6/http';
import { Counter } from 'k6/metrics';

const BASE = `${__ENV.BASE_URL || 'http://localhost:3000'}/api/v1`;
const CUSTOMERS = Number(__ENV.CUSTOMERS || 20);
const PASSWORD = __ENV.SAMPLE_PASSWORD || 'sample-owner-password';
const json = { headers: { 'Content-Type': 'application/json' } };

const won = new Counter('holds_won');
const lost = new Counter('holds_lost');
const errors = new Counter('holds_error');

export const options = {
  scenarios: {
    // Every VU fires once, all at the same time.
    contention: { executor: 'per-vu-iterations', vus: CUSTOMERS, iterations: 1, maxDuration: '30s' },
  },
  thresholds: {
    holds_won: ['count==1'], // the database lets exactly one hold through
    holds_error: ['count==0'], // losers get 409 SEAT_LOCKED, never 5xx
    'http_req_duration{name:hold}': ['p(95)<1000'],
  },
};

export function setup() {
  const tokens = [];
  for (let i = 1; i <= CUSTOMERS; i++) {
    const res = http.post(`${BASE}/auth/login`, JSON.stringify({ email: `customer${i}@sample.invalid`, password: PASSWORD }), json);
    if (res.status !== 200) fail(`login customer${i} failed: ${res.status} (seed sample data, RATE_LIMIT_ENABLED=false?)`);
    tokens.push(res.json('accessToken'));
  }
  const venues = http.get(`${BASE}/venues?type=CINEMA&limit=100`).json('items');
  const cinema = venues.find((v) => v.name === 'Sample Cinema Thimphu');
  if (!cinema) fail('Sample Cinema Thimphu not found: run the seed with SEED_SAMPLE_DATA=true');
  const schedules = http.get(`${BASE}/venues/${cinema.id}/schedules`).json('items');
  if (!schedules.length) fail('no upcoming sample showtimes: run the seed again');
  const detail = http.get(`${BASE}/schedules/${schedules[0].id}`).json();
  const seat = detail.seats.find((s) => s.state === 'AVAILABLE');
  if (!seat) fail('no free seat left on the first sample showtime');
  return { tokens, scheduleId: detail.id, seatId: seat.id, seat: seat.identifier };
}

export default function (data) {
  const token = data.tokens[(exec.vu.idInTest - 1) % data.tokens.length];
  const res = http.post(`${BASE}/bookings`, JSON.stringify({ scheduleId: data.scheduleId, seatIds: [data.seatId] }), {
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, 'Idempotency-Key': `k6-${exec.vu.idInTest}-${Date.now()}` },
    tags: { name: 'hold' },
  });
  if (res.status === 201) won.add(1);
  else if (res.status === 409) lost.add(1);
  else errors.add(1);
  check(res, { 'won (201) or just taken (409)': (r) => r.status === 201 || r.status === 409 });
}

export function teardown(data) {
  const detail = http.get(`${BASE}/schedules/${data.scheduleId}`).json();
  const seat = detail.seats.find((s) => s.id === data.seatId);
  check(seat, { 'seat ends LOCKED (held by the one winner)': (s) => s && s.state === 'LOCKED' });
}
