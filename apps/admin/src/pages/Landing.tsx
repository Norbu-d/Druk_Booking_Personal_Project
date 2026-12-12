import { useEffect, useState } from 'react';
import { BrandMark } from './Brand';

/**
 * Public front page of the web app: what Druk Booking does for customers and for venue owners, and the way into
 * the dashboard. One orchestrated load-in (headline, phone, side cards); afterwards only the phone screen changes
 * on its own, and everything else moves when someone clicks.
 */
export function Landing({ onSignIn }: { onSignIn: () => void }) {
  return (
    <div className="min-h-screen bg-mist p-2 sm:p-4">
      <Hero onSignIn={onSignIn} />
      <HowItWorks />
      <ForOwners onSignIn={onSignIn} />
      <Footer />
    </div>
  );
}

function Hero({ onSignIn }: { onSignIn: () => void }) {
  return (
    <section className="sky relative isolate overflow-hidden rounded-[32px] text-white sm:rounded-[40px]" aria-labelledby="hero-title">
      <img
        src="/img/taktsang.webp"
        alt=""
        fetchPriority="high"
        className="absolute inset-0 -z-10 h-full w-full object-cover object-[50%_80%] opacity-90 mix-blend-luminosity"
      />
      <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-b from-valley-deep/70 via-valley/35 to-valley-deep/80" />

      <header className="animate-rise flex items-center justify-between gap-4 px-5 pt-5 sm:px-10 sm:pt-8">
        <a href="#/" className="flex items-center gap-3" aria-label="Druk Booking home">
          <BrandMark />
          <span className="font-display text-lg font-medium tracking-tight">Druk Booking</span>
        </a>
        <nav aria-label="Page" className="glass hidden rounded-full p-1.5 md:block">
          <ul className="flex text-sm">
            {[
              ['#how', 'How it works'],
              ['#venues', 'Venues'],
              ['#owners', 'For venue owners'],
            ].map(([href, label]) => (
              <li key={href}>
                <a href={href} className="block rounded-full px-5 py-2 text-white/85 transition hover:bg-white/15 hover:text-white">
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <button type="button" onClick={onSignIn} className="rounded-full bg-white px-6 py-2.5 text-sm font-semibold text-navy transition hover:bg-mist active:scale-[0.98]">
          Sign in
        </button>
      </header>

      <div className="px-5 pt-14 text-center sm:px-10 sm:pt-16">
        <h1 id="hero-title" className="font-display text-[clamp(2.1rem,6vw,4.6rem)] leading-[1.05] tracking-[-0.02em]">
          <span className="animate-rise block font-light [animation-delay:120ms]">Book every seat</span>
          <span className="animate-rise block font-semibold [animation-delay:240ms]">across Bhutan</span>
        </h1>
        <p className="animate-rise mx-auto mt-6 max-w-[46ch] text-base text-white/80 [animation-delay:380ms] sm:text-lg">
          Cinema tickets and futsal courts in one app. Pick a time, choose your seats on a live map, pay, and show the QR code at the door.
        </p>
      </div>

      <div className="relative mx-auto mt-12 grid max-w-6xl grid-cols-1 items-end gap-6 px-5 sm:px-10 lg:mt-6 lg:grid-cols-[1fr_auto_1fr]">
        <OwnerCard onSignIn={onSignIn} />
        <PhoneDemo />
        <VenueKinds />
      </div>
    </section>
  );
}

/** Left card: the way in for venue owners. */
function OwnerCard({ onSignIn }: { onSignIn: () => void }) {
  return (
    <div className="animate-settle order-2 space-y-5 pb-10 [animation-delay:900ms] lg:order-1 lg:max-w-xs lg:pb-24">
      <div className="space-y-2">
        <p className="font-display text-2xl font-light leading-tight">Run a cinema or court?</p>
        <p className="text-sm leading-relaxed text-white/75">
          Put showtimes and court slots online, block seats for repairs or guests, scan tickets at the door and see every payout.
        </p>
      </div>
      <button type="button" onClick={onSignIn} className="rounded-full bg-white px-6 py-3 text-sm font-semibold text-navy transition hover:bg-mist active:scale-[0.98]">
        Open the dashboard
      </button>
      <ul aria-label="Venue types" className="flex flex-wrap gap-2 pt-4 text-xs text-white/80">
        {['Cinema', 'Futsal', 'Archery', 'Basketball', 'Events'].map((t, i) => (
          <li key={t} className={`rounded-full border px-3 py-1 ${i < 2 ? 'border-white/40 bg-white/10' : 'border-white/15 text-white/50'}`}>
            {t}
            {i >= 2 && <span className="sr-only"> (coming)</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

const KINDS = [
  { id: 'cinema', title: 'Cinema halls', text: 'Pick exact seats on a live map. VIP and premium rows carry their own price.', img: '/img/cinema.webp' },
  { id: 'futsal', title: 'Futsal courts', text: 'Hourly slots per court, shown as a time grid. The whole court is yours for the hour.', img: '/img/futsal.webp' },
  { id: 'events', title: 'Archery and events', text: 'Archery grounds and festival tickets are the next venues to join.', img: '/img/dzong.webp' },
] as const;

/** Right card: venue kinds, switched by the person (dots or the photos), never on a timer. */
function VenueKinds() {
  const [active, setActive] = useState(0);
  const kind = KINDS[active]!;
  return (
    <section id="venues" aria-label="Venues" className="glass animate-settle order-3 mb-10 scroll-mt-6 space-y-4 rounded-[28px] p-4 [animation-delay:1050ms] lg:mb-24 lg:max-w-sm lg:justify-self-end">
      <div className="flex items-center justify-between">
        <div role="tablist" aria-label="Venue kinds" className="flex gap-2">
          {KINDS.map((k, i) => (
            <button
              key={k.id}
              type="button"
              role="tab"
              aria-selected={i === active}
              aria-label={k.title}
              onClick={() => setActive(i)}
              className={`h-7 w-7 rounded-full border transition ${i === active ? 'border-white bg-white/25' : 'border-white/40 hover:border-white/70'}`}
            >
              <span className={`mx-auto block h-2 w-2 rounded-full transition ${i === active ? 'bg-white' : 'bg-transparent'}`} />
            </button>
          ))}
        </div>
        <span className="rounded-full bg-white/15 px-3 py-1 text-xs text-white/85">Live in the app</span>
      </div>
      <div className="flex h-40 gap-2">
        {KINDS.map((k, i) => (
          <button
            key={k.id}
            type="button"
            tabIndex={-1}
            aria-hidden
            onClick={() => setActive(i)}
            style={{ flexGrow: i === active ? 4 : 1 }}
            className="relative basis-0 overflow-hidden rounded-2xl transition-[flex-grow] duration-700 ease-[var(--ease-glide)]"
          >
            <img src={k.img} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
          </button>
        ))}
      </div>
      <div role="tabpanel" aria-live="polite" className="space-y-1 px-1 pb-1">
        <p className="font-display text-base font-medium">{kind.title}</p>
        <p className="text-sm leading-relaxed text-white/75">{kind.text}</p>
      </div>
    </section>
  );
}

const SCREENS = ['home', 'seats', 'ticket'] as const;
type Screen = (typeof SCREENS)[number];

/** The app itself: three real screens that crossfade slowly (stops for reduced motion or while hovered). */
function PhoneDemo() {
  const [screen, setScreen] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const id = window.setInterval(() => setScreen((s) => (s + 1) % SCREENS.length), 4500);
    return () => window.clearInterval(id);
  }, [paused]);

  return (
    <figure
      className="animate-phone order-1 mx-auto w-[270px] [animation-delay:520ms] sm:w-[300px] lg:order-2"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <figcaption className="sr-only">The Druk Booking app: the home screen with films now showing, a cinema seat map, and a QR ticket.</figcaption>
      <div aria-hidden className="relative h-[520px] overflow-hidden rounded-t-[46px] border-[9px] border-b-0 border-[#0d1218] bg-[#0b0b09] shadow-[0_40px_80px_-30px_rgb(8_20_40/0.9)] sm:h-[560px]">
        <div className="absolute left-1/2 top-2.5 z-20 h-6 w-24 -translate-x-1/2 rounded-full bg-[#0d1218]" />
        {SCREENS.map((s, i) => (
          <div key={s} className={`absolute inset-0 transition-opacity duration-1000 ${i === screen ? 'opacity-100' : 'opacity-0'}`}>
            <PhoneScreen screen={s} />
          </div>
        ))}
      </div>
      <div className="flex justify-center gap-1.5 pt-3 lg:hidden" aria-hidden>
        {SCREENS.map((s, i) => (
          <span key={s} className={`h-1.5 rounded-full transition-all ${i === screen ? 'w-5 bg-white' : 'w-1.5 bg-white/40'}`} />
        ))}
      </div>
    </figure>
  );
}

function PhoneScreen({ screen }: { screen: Screen }) {
  if (screen === 'home') {
    return (
      <div className="space-y-5 px-5 pt-14 text-white">
        <div>
          <p className="font-display text-xl font-light">Kuzuzangpo, Pema</p>
          <p className="text-xs text-[#8a8a80]">What would you like to book today?</p>
        </div>
        <p className="text-[10px] text-[#8a8a80]">Now showing</p>
        <div className="flex gap-3">
          {[
            ['/img/cinema.webp', 'The Mountain Road', 'Sat 18:00'],
            ['/img/dordenma.webp', 'Archers of Paro', 'Today 14:00'],
          ].map(([img, title, when]) => (
            <div key={title} className="w-[104px] space-y-1.5">
              <img src={img} alt="" className="h-36 w-full rounded-2xl object-cover" />
              <p className="text-[11px] font-semibold leading-tight">{title}</p>
              <p className="text-[10px] text-[#8a8a80]">{when}</p>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          {[
            ['/img/cinema.webp', 'Norzin Cinema', 'Cinema'],
            ['/img/futsal.webp', 'Chubachu Futsal', 'Futsal'],
          ].map(([img, name, type]) => (
            <div key={name} className="overflow-hidden rounded-2xl border border-[#2a2a24] bg-[#161612]">
              <img src={img} alt="" className="h-16 w-full object-cover" />
              <div className="space-y-0.5 p-2.5">
                <p className="text-[11px] font-semibold leading-tight">{name}</p>
                <p className="text-[9px] text-[#8a8a80]">{type}, Thimphu</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }
  if (screen === 'seats') {
    const taken = new Set(['A3', 'A4', 'B6', 'C2', 'C3', 'D7', 'E4', 'E5']);
    const mine = new Set(['C5', 'C6']);
    return (
      <div className="space-y-5 px-5 pt-14 text-white">
        <div>
          <p className="text-sm font-semibold">The Mountain Road</p>
          <p className="text-[10px] text-[#8a8a80]">Hall 1, today 18:00</p>
        </div>
        <div className="mx-auto h-1.5 w-4/5 rounded-full bg-gradient-to-r from-transparent via-[#f5b82e] to-transparent opacity-80" />
        <p className="-mt-3 text-center text-[9px] text-[#8a8a80]">Screen</p>
        <div className="space-y-2">
          {['A', 'B', 'C', 'D', 'E', 'F'].map((row) => (
            <div key={row} className="flex items-center justify-center gap-1.5">
              <span className="w-3 text-[9px] text-[#8a8a80]">{row}</span>
              {Array.from({ length: 8 }, (_, n) => {
                const id = `${row}${n + 1}`;
                const style = mine.has(id) ? 'bg-[#f5b82e]' : taken.has(id) ? 'bg-[#2a2a24]' : row === 'F' ? 'border border-[#c98f0a]/70' : 'border border-[#3a3a32]';
                return <span key={id} className={`h-5 w-5 rounded-md ${style}`} />;
              })}
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between rounded-2xl border border-[#2a2a24] bg-[#161612] p-3">
          <div>
            <p className="text-[10px] text-[#8a8a80]">2 of 10 seats</p>
            <p className="text-sm font-semibold">C5, C6</p>
          </div>
          <span className="rounded-full bg-[#f5b82e] px-4 py-2 text-[11px] font-semibold text-[#0b0b09]">Hold seats</span>
        </div>
      </div>
    );
  }
  return (
    <div className="flex h-full flex-col items-center space-y-4 px-6 pt-14 text-white">
      <p className="self-start text-sm font-semibold">Your ticket</p>
      <div className="w-full space-y-4 rounded-3xl border border-[#2a2a24] bg-[#161612] p-5 text-center">
        <div className="mx-auto w-fit rounded-2xl bg-white p-3">
          <PseudoQr />
        </div>
        <p className="text-[11px] text-[#c9c9bd]">Show this code at the entrance.</p>
      </div>
      <div className="w-full space-y-1 rounded-2xl border border-[#2a2a24] bg-[#161612] p-4">
        <p className="text-sm font-semibold">The Mountain Road</p>
        <p className="text-[10px] text-[#8a8a80]">Norzin Cinema, Hall 1, seats C5 and C6</p>
        <p className="pt-1 text-[10px] text-[#7fd49b]">Confirmed, Nu 600.00 paid</p>
      </div>
    </div>
  );
}

/** A QR-like pattern for the demo phone (not a scannable code). */
function PseudoQr() {
  const size = 21;
  const finder = (r: number, c: number) => {
    for (const [fr, fc] of [
      [0, 0],
      [0, size - 7],
      [size - 7, 0],
    ] as const) {
      const y = r - fr;
      const x = c - fc;
      if (y >= 0 && y < 7 && x >= 0 && x < 7) return y === 0 || y === 6 || x === 0 || x === 6 || (y >= 2 && y <= 4 && x >= 2 && x <= 4) ? 1 : 0;
    }
    return null;
  };
  const cells: boolean[] = [];
  let seed = 0x5eed;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      const f = finder(r, c);
      cells.push(f === null ? seed % 7 < 3 : f === 1);
    }
  }
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="h-28 w-28" shapeRendering="crispEdges">
      {cells.map((on, i) => (on ? <rect key={i} x={i % size} y={Math.floor(i / size)} width="1" height="1" fill="#0b0b09" /> : null))}
    </svg>
  );
}

function HowItWorks() {
  const steps = [
    { title: 'Pick a time', text: 'Browse cinemas and courts near you. Every showtime and slot shows the seats still free.' },
    { title: 'Choose your seats', text: 'Tap seats on the live map. They are held for you for 10 minutes while you pay.' },
    { title: 'Show your QR', text: 'Pay in the app and your ticket appears at once. Staff scan it at the door.' },
  ];
  return (
    <section id="how" aria-labelledby="how-title" className="mx-auto max-w-6xl scroll-mt-6 px-4 py-20 sm:px-8 sm:py-28">
      <h2 id="how-title" className="font-display text-[clamp(1.7rem,3.6vw,2.8rem)] leading-tight tracking-tight">
        <span className="block font-light">From showtime</span>
        <span className="block font-semibold">to your seat</span>
      </h2>
      <ol className="mt-12 grid gap-4 md:grid-cols-3">
        {steps.map((s, i) => (
          <li key={s.title} className="glass-milk space-y-3 rounded-[28px] p-6">
            <span className="sky flex h-10 w-10 items-center justify-center rounded-full font-display text-sm text-white">{i + 1}</span>
            <p className="font-display text-lg font-medium">{s.title}</p>
            <p className="text-sm leading-relaxed text-slate-600">{s.text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

function ForOwners({ onSignIn }: { onSignIn: () => void }) {
  const features = [
    ['Showtimes and court slots', 'Add one showtime, or a month of hourly slots in one go.'],
    ['Seats you control', 'Block a broken row or house seats; customers see them as taken.'],
    ['Sales and payouts', 'Every booking, refund and payout statement in your venue’s time.'],
    ['Tickets at the door', 'Scan QR codes from any phone or laptop camera.'],
  ];
  return (
    <section id="owners" aria-labelledby="owners-title" className="sky relative isolate scroll-mt-6 overflow-hidden rounded-[32px] text-white sm:rounded-[40px]">
      <img src="/img/dzong.webp" alt="" loading="lazy" className="absolute inset-0 -z-10 h-full w-full object-cover opacity-35 mix-blend-luminosity" />
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-16 sm:px-10 sm:py-24 lg:grid-cols-[1fr_1.1fr] lg:items-center">
        <div className="space-y-6">
          <h2 id="owners-title" className="font-display text-[clamp(1.7rem,3.6vw,2.8rem)] leading-tight tracking-tight">
            <span className="block font-light">One dashboard</span>
            <span className="block font-semibold">for your venue</span>
          </h2>
          <p className="max-w-[48ch] text-white/80">
            Venue owners register in the app, and the Druk Booking team approves the venue. From then on, everything runs from here.
          </p>
          <button type="button" onClick={onSignIn} className="rounded-full bg-white px-6 py-3 text-sm font-semibold text-navy transition hover:bg-mist active:scale-[0.98]">
            Sign in to the dashboard
          </button>
        </div>
        <ul className="grid gap-3 sm:grid-cols-2">
          {features.map(([title, text]) => (
            <li key={title} className="glass space-y-2 rounded-[24px] p-5">
              <p className="font-display text-sm font-medium">{title}</p>
              <p className="text-sm leading-relaxed text-white/75">{text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-10 text-sm text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-8">
      <p className="flex items-center gap-2 text-navy">
        <BrandMark small />
        <span>Druk Booking, Thimphu</span>
      </p>
      <p className="text-xs">
        Photos on Unsplash by Aaron Santelices, Jake Hills, Pascal Swier, Pema Gyamtsho and Raimond Klavins.
      </p>
    </footer>
  );
}
