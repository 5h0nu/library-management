import React from 'react';
import type { Book } from '../../types/library';

interface BookCoverArtworkProps {
  book: Pick<Book, 'title' | 'author' | 'category' | 'coverUrl' | 'coverColor' | 'shelfId'>;
  className?: string;
  compact?: boolean;
}

export const BookCoverArtwork: React.FC<BookCoverArtworkProps> = ({
  book,
  className = '',
  compact = false,
}) => {
  if (book.coverUrl) {
    return (
      <div className={`relative overflow-hidden rounded-lg bg-slate-900 ${className}`}>
        <img
          src={book.coverUrl}
          alt={book.title}
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative flex flex-col justify-between overflow-hidden rounded-lg border border-white/15 p-3 shadow-lg ${className}`}
      style={{
        background: `linear-gradient(145deg, ${book.coverColor || '#0284c7'}ee 0%, #091224 100%)`,
      }}
    >
      <div className="pointer-events-none absolute inset-y-0 left-0 w-2 bg-black/30" />
      <div className="pointer-events-none absolute -right-6 -top-6 h-20 w-20 rounded-full bg-white/10 blur-xl" />

      <div className="relative z-10 flex items-center justify-between gap-1 pl-1">
        <span className="truncate rounded bg-black/35 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-cyan-200">
          {book.shelfId}
        </span>
        {!compact && (
          <span className="truncate text-[10px] font-medium text-white/75">
            {book.category}
          </span>
        )}
      </div>

      <div className="relative z-10 pl-1">
        <p
          className={`font-display font-semibold leading-tight text-white ${
            compact ? 'line-clamp-2 text-xs' : 'line-clamp-3 text-sm'
          }`}
        >
          {book.title}
        </p>
        <p className="mt-1 truncate text-[11px] text-slate-200/80">
          {book.author}
        </p>
      </div>
    </div>
  );
};
