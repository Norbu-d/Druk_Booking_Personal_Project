import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createMovieSchema, type Movie, type OwnVenue } from '@druk/shared';
import { type FormEvent, useState } from 'react';
import { createMovie, listMovies, moviesQuery, setMovieArchived, updateMovie } from '../lib/movies';
import { formatRuntime } from '../lib/time';
import { getMyVenue } from '../lib/venues';
import { Card, Feedback, inputClass, Notice, primaryButton, quietButton } from './ui';
import { VENUE_QUERY } from './VenueProfilePage';

type Message = { tone: 'ok' | 'error'; text: string } | null;

/** Venue admin: the films the cinema screens. Showtimes pick one and copy its title, synopsis and poster. */
export function MoviesPage() {
  const venue = useQuery({ queryKey: VENUE_QUERY, queryFn: getMyVenue });
  if (venue.isPending) return <p className="text-slate-500">Loading…</p>;
  if (venue.isError) return <Notice tone="error">{venue.error.message}</Notice>;
  if (!venue.data) return <Notice tone="info">This account has no venue yet.</Notice>;
  if (venue.data.status !== 'APPROVED') return <Notice tone="info">Films can be added once your venue is approved and active.</Notice>;
  return <Movies venue={venue.data} />;
}

function Movies({ venue }: { venue: OwnVenue }) {
  const movies = useQuery({ queryKey: moviesQuery(venue.id), queryFn: () => listMovies(venue.id) });
  const [editing, setEditing] = useState<Movie | null>(null);
  const active = movies.data?.filter((m) => !m.archivedAt) ?? [];
  const archived = movies.data?.filter((m) => m.archivedAt) ?? [];

  return (
    <div className="space-y-6">
      <MovieForm key={editing?.id ?? 'new'} venueId={venue.id} movie={editing} onDone={() => setEditing(null)} />
      <Card title="Films" subtitle="Pick one when adding a showtime. Editing a film updates its showtimes that have not started.">
        {movies.isPending && <p className="text-sm text-slate-500">Loading films…</p>}
        {movies.isError && <Notice tone="error">{movies.error.message}</Notice>}
        {movies.data && active.length === 0 && <p className="text-sm text-slate-500">No films yet. Add the first one above.</p>}
        <ul className="divide-y divide-slate-100">
          {active.map((m) => (
            <MovieRow key={m.id} venueId={venue.id} movie={m} onEdit={() => setEditing(m)} />
          ))}
        </ul>
        {archived.length > 0 && (
          <details className="mt-4">
            <summary className="cursor-pointer text-sm text-slate-500">Archived ({archived.length})</summary>
            <ul className="divide-y divide-slate-100">
              {archived.map((m) => (
                <MovieRow key={m.id} venueId={venue.id} movie={m} onEdit={() => setEditing(m)} />
              ))}
            </ul>
          </details>
        )}
      </Card>
    </div>
  );
}

function Poster({ url, title, size }: { url: string | null; title: string; size: 'sm' | 'lg' }) {
  const box = size === 'sm' ? 'h-16 w-11' : 'h-36 w-24';
  if (!url) return <div aria-hidden className={`${box} flex shrink-0 items-center justify-center rounded bg-slate-200 text-lg font-semibold text-slate-400`}>{title.charAt(0)}</div>;
  return <img src={url} alt={`Poster of ${title}`} className={`${box} shrink-0 rounded object-cover`} referrerPolicy="no-referrer" />;
}

function MovieRow({ venueId, movie, onEdit }: { venueId: string; movie: Movie; onEdit: () => void }) {
  const queryClient = useQueryClient();
  const [message, setMessage] = useState<Message>(null);
  const toggle = useMutation({
    mutationFn: () => setMovieArchived(venueId, movie.id, !movie.archivedAt),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: moviesQuery(venueId) }),
    onError: (e) => setMessage({ tone: 'error', text: e.message }),
  });
  const facts = [formatRuntime(movie.runtimeMinutes), movie.rating, movie.language].filter(Boolean).join(' · ');
  return (
    <li className="flex items-start gap-3 py-3">
      <Poster url={movie.posterUrl} title={movie.title} size="sm" />
      <div className="min-w-0 flex-1">
        <p className="font-medium">{movie.title}</p>
        <p className="text-sm text-slate-500">{facts}</p>
        <p className="text-xs text-slate-400">{movie.upcomingShows === 0 ? 'No upcoming showtimes' : `${movie.upcomingShows} upcoming showtime${movie.upcomingShows === 1 ? '' : 's'}`}</p>
        <Feedback message={message} />
      </div>
      <div className="flex shrink-0 gap-2">
        <button type="button" className={quietButton} onClick={onEdit}>
          Edit
        </button>
        <button type="button" className={quietButton} disabled={toggle.isPending} onClick={() => toggle.mutate()}>
          {movie.archivedAt ? 'Restore' : 'Archive'}
        </button>
      </div>
    </li>
  );
}

/** Adds a film, or edits the given one. Empty optional fields are cleared on edit. */
function MovieForm({ venueId, movie, onDone }: { venueId: string; movie: Movie | null; onDone: () => void }) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState(movie?.title ?? '');
  const [runtime, setRuntime] = useState(movie ? String(movie.runtimeMinutes) : '');
  const [rating, setRating] = useState(movie?.rating ?? '');
  const [language, setLanguage] = useState(movie?.language ?? '');
  const [posterUrl, setPosterUrl] = useState(movie?.posterUrl ?? '');
  const [synopsis, setSynopsis] = useState(movie?.synopsis ?? '');
  const [message, setMessage] = useState<Message>(null);
  const save = useMutation({
    mutationFn: (input: ReturnType<typeof createMovieSchema.parse>) =>
      movie
        ? updateMovie(venueId, movie.id, {
            ...input,
            synopsis: input.synopsis ?? null,
            posterUrl: input.posterUrl ?? null,
            rating: input.rating ?? null,
            language: input.language ?? null,
          })
        : createMovie(venueId, input),
    onSuccess: async (m) => {
      await queryClient.invalidateQueries({ queryKey: moviesQuery(venueId) });
      if (movie) {
        await queryClient.invalidateQueries({ queryKey: ['schedules', venueId] });
        onDone();
      } else {
        setTitle('');
        setRuntime('');
        setRating('');
        setLanguage('');
        setPosterUrl('');
        setSynopsis('');
        setMessage({ tone: 'ok', text: `${m.title} added` });
      }
    },
    onError: (e) => setMessage({ tone: 'error', text: e.message }),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setMessage(null);
    const optional = (s: string) => (s.trim() ? s.trim() : undefined);
    const parsed = createMovieSchema.safeParse({
      title,
      runtimeMinutes: Number(runtime),
      rating: optional(rating),
      language: optional(language),
      posterUrl: optional(posterUrl),
      synopsis: optional(synopsis),
    });
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const field = issue?.path[0] === 'runtimeMinutes' ? 'Enter the runtime in minutes, like 135' : issue?.message;
      return setMessage({ tone: 'error', text: field ?? 'Check the fields' });
    }
    save.mutate(parsed.data);
  };

  const previewable = /^https:\/\/\S+$/.test(posterUrl.trim());
  return (
    <Card title={movie ? `Edit ${movie.title}` : 'Add a film'} subtitle="Poster: an https:// image link (uploads come later)." label={movie ? 'Edit film' : 'Add a film'}>
      <form onSubmit={submit} className="flex flex-col gap-4 sm:flex-row">
        <Poster url={previewable ? posterUrl.trim() : null} title={title || '?'} size="lg" />
        <div className="flex-1 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm font-medium sm:col-span-2">
              Title
              <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} className={inputClass} />
            </label>
            <label className="block text-sm font-medium">
              Runtime (minutes)
              <input value={runtime} onChange={(e) => setRuntime(e.target.value)} inputMode="numeric" placeholder="135" className={inputClass} />
            </label>
            <label className="block text-sm font-medium">
              Rating
              <input value={rating} onChange={(e) => setRating(e.target.value)} maxLength={16} placeholder="U, PG, 15+, A" className={inputClass} />
            </label>
            <label className="block text-sm font-medium">
              Language
              <input value={language} onChange={(e) => setLanguage(e.target.value)} maxLength={40} placeholder="Dzongkha" className={inputClass} />
            </label>
            <label className="block text-sm font-medium">
              Poster link
              <input value={posterUrl} onChange={(e) => setPosterUrl(e.target.value)} type="url" placeholder="https://…" className={inputClass} />
            </label>
            <label className="block text-sm font-medium sm:col-span-2">
              Synopsis
              <textarea value={synopsis} onChange={(e) => setSynopsis(e.target.value)} maxLength={2000} rows={3} className={inputClass} />
            </label>
          </div>
          <div className="flex items-center gap-3">
            <button type="submit" disabled={save.isPending || !title.trim() || !runtime.trim()} className={primaryButton}>
              {save.isPending ? 'Saving…' : movie ? 'Save changes' : 'Add film'}
            </button>
            {movie && (
              <button type="button" className={quietButton} onClick={onDone}>
                Cancel
              </button>
            )}
            <Feedback message={message} />
          </div>
        </div>
      </form>
    </Card>
  );
}
