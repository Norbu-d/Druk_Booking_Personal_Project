/** Druk Booking mark: a white disc with a thunder-dragon bolt; small for footers and headers on light ground. */
export function BrandMark({ small }: { small?: boolean }) {
  const box = small ? 'h-7 w-7' : 'h-10 w-10';
  return (
    <span aria-hidden className={`${box} inline-flex shrink-0 items-center justify-center rounded-full bg-white shadow-[0_6px_16px_-8px_rgb(14_39_66/0.6)]`}>
      <svg viewBox="0 0 24 24" className={small ? 'h-4 w-4' : 'h-5 w-5'}>
        <path d="M13.5 2 5 13.2h5.6L9.4 22 19 9.8h-5.8L13.5 2Z" fill="#0e2742" />
        <circle cx="18.6" cy="4.6" r="1.6" fill="#f2a23c" />
      </svg>
    </span>
  );
}
