import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  BookMarked,
  BookOpen,
  Boxes,
  Compass,
  Cpu,
  GraduationCap,
  Layers,
  LogIn,
  LogOut,
  MapPin,
  Navigation,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { useLibrary } from '../../context/LibraryContext';
import { searchBooksQuery } from '../../services/libraryService';
import { BookCoverArtwork } from '../common/BookCoverArtwork';
import { LandingHeroCanvas } from './LandingHeroCanvas';

export const LandingPage: React.FC = () => {
  const {
    state,
    session,
    setActiveView,
    openAuthModal,
    logout,
    guideToBookIn3D,
    open3DLibraryWithQuery,
    backendConnected,
  } = useLibrary();

  const [quickQuery, setQuickQuery] = useState('');

  const quickResults = useMemo(() => {
    if (!quickQuery.trim()) return [];
    return searchBooksQuery(state.books, quickQuery).slice(0, 5);
  }, [quickQuery, state.books]);

  const featuredBooks = useMemo(
    () =>
      [...state.books]
        .sort((a, b) => b.searchCount - a.searchCount)
        .slice(0, 6),
    [state.books]
  );

  const recentBooks = useMemo(
    () =>
      [...state.books]
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 6),
    [state.books]
  );

  const stats = useMemo(() => {
    const totalBooks = state.books.reduce((sum, b) => sum + b.totalCopies, 0);
    const availableBooks = state.books.reduce(
      (sum, b) => sum + b.availableCopies,
      0
    );
    return {
      titles: state.books.length,
      totalCopies: totalBooks,
      availableBooks,
      shelves: state.layout.bookshelves.length,
      zones: state.layout.zones.length,
      students: state.students.length,
    };
  }, [state]);

  return (
    <div className="min-h-[100dvh] bg-[#060b16] text-slate-100 cyber-grid-bg">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#060b16]/85 backdrop-blur-xl">
        <div className="landscape-compact-bar safe-inset-x mx-auto flex max-w-7xl items-center justify-between gap-2 py-3 sm:px-6 sm:py-3.5">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 to-blue-600 shadow-lg shadow-cyan-500/25 sm:h-10 sm:w-10">
              <Boxes className="h-4 w-4 text-white sm:h-5 sm:w-5" />
            </div>
            <div className="min-w-0">
              <span className="font-display text-base font-bold tracking-tight text-white sm:text-lg">
                LIBRAVERSE
              </span>
              <p className="landscape-hide-sub truncate text-[11px] font-medium tracking-wide text-cyan-400">
                Your Library. Your Space. Your World.
              </p>
            </div>
          </div>

          <nav className="hidden items-center gap-5 text-sm font-medium text-slate-300 lg:flex">
            <button
              onClick={() => setActiveView('library3d')}
              className="transition hover:text-cyan-300"
            >
              3D Virtual Library
            </button>
            <a href="#featured" className="transition hover:text-cyan-300">
              Featured Books
            </a>
            <a href="#recent" className="transition hover:text-cyan-300">
              New Arrivals
            </a>
            <button
              onClick={() =>
                session
                  ? setActiveView(
                      session.role === 'admin' ? 'admin' : 'student'
                    )
                  : openAuthModal('student')
              }
              className="transition hover:text-cyan-300"
            >
              {session?.role === 'admin' ? 'Admin Console' : 'Student Portal'}
            </button>
          </nav>

          <div className="flex items-center gap-2.5">
            <span className="hidden items-center gap-1.5 rounded-full border border-white/10 bg-slate-900/80 px-2.5 py-1 font-mono text-[10px] text-slate-300 lg:inline-flex">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  backendConnected ? 'bg-emerald-400' : 'bg-cyan-400'
                }`}
              />
              {backendConnected ? 'MYSQL + LIVE WS' : 'LOCAL FALLBACK'}
            </span>

            {session ? (
              <div className="flex items-center gap-2">
                <button
                  onClick={() =>
                    setActiveView(
                      session.role === 'admin' ? 'admin' : 'student'
                    )
                  }
                  className="inline-flex items-center gap-2 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/20"
                >
                  {session.role === 'admin' ? (
                    <ShieldCheck className="h-4 w-4 text-indigo-300" />
                  ) : (
                    <GraduationCap className="h-4 w-4 text-cyan-300" />
                  )}
                  <span className="hidden sm:inline">{session.name}</span>
                </button>
                <button
                  onClick={() => void logout()}
                  title="Sign out"
                  className="rounded-xl border border-white/10 bg-slate-900/70 p-2 text-slate-400 transition hover:text-white"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => openAuthModal('student')}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/15 bg-slate-900/80 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-cyan-400/50 hover:text-white sm:px-3.5"
                >
                  <LogIn className="h-3.5 w-3.5 text-cyan-400" />
                  <span className="hidden sm:inline">Student Login</span>
                  <span className="sm:hidden">Login</span>
                </button>
                <button
                  onClick={() => openAuthModal('admin')}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-2 text-xs font-semibold text-indigo-200 transition hover:bg-indigo-500/20 sm:px-3"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Admin</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="landscape-hero-section relative overflow-hidden pb-12 pt-8 sm:pb-16 sm:pt-14">
        <div className="pointer-events-none absolute -left-32 top-12 h-96 w-96 rounded-full bg-cyan-500/15 blur-[120px]" />
        <div className="pointer-events-none absolute -right-24 top-24 h-96 w-96 rounded-full bg-blue-600/15 blur-[130px]" />

        <div className="landscape-hero-grid safe-inset-x mx-auto grid max-w-7xl items-center gap-6 sm:gap-10 sm:px-6 lg:grid-cols-12">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="landscape-hero-col min-w-0 lg:col-span-6"
          >
            <div className="landscape-hide-sub mb-4 inline-flex items-center gap-2 rounded-full border border-cyan-400/30 bg-cyan-500/10 px-3.5 py-1.5 text-xs font-medium text-cyan-300">
              <Sparkles className="h-3.5 w-3.5" />
              Next-Gen 3D University Library Digital Twin
            </div>

            <h1 className="landscape-hero-title font-display text-3xl font-bold leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-6xl">
              Walk Inside Your{' '}
              <span className="bg-gradient-to-r from-cyan-300 via-sky-400 to-indigo-400 bg-clip-text text-transparent">
                Smart 3D Campus Library
              </span>
            </h1>

            <p className="landscape-hero-desc mt-4 max-w-xl text-sm leading-relaxed text-slate-300 sm:mt-5 sm:text-base">
              Explore a full architectural 3D college library in third-person or
              first-person view. Search any textbook and let our animated 3D
              guide walk along real aisles directly to the exact shelf, rack,
              and book.
            </p>

            {/* Primary CTA Buttons */}
            <div className="mt-4 flex flex-wrap items-center gap-2.5 sm:mt-7 sm:gap-3.5">
              <button
                onClick={() => setActiveView('library3d')}
                className="group relative inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-gradient-to-r from-cyan-500 via-sky-500 to-blue-600 px-4 py-2.5 font-display text-xs font-bold tracking-wide text-white shadow-[0_0_32px_rgba(6,182,212,0.45)] transition hover:scale-[1.02] hover:brightness-110 sm:gap-2.5 sm:px-6 sm:py-4 sm:text-sm"
              >
                <Compass className="h-4 w-4 transition-transform group-hover:rotate-45 sm:h-5 sm:w-5" />
                ENTER VIRTUAL LIBRARY
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </button>

              <button
                onClick={() => open3DLibraryWithQuery('')}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl border border-cyan-400/30 bg-slate-900/80 px-4 py-2.5 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/15 sm:px-5 sm:py-4 sm:text-sm"
              >
                <Search className="h-4 w-4 text-cyan-400" />
                Search Books
              </button>

              <button
                onClick={() => setActiveView('library3d')}
                className="landscape-hide-sub inline-flex min-h-[44px] items-center gap-2 rounded-2xl border border-white/15 bg-white/5 px-5 py-4 text-sm font-semibold text-slate-200 transition hover:bg-white/10"
              >
                <Navigation className="h-4 w-4 text-indigo-300" />
                Explore Library
              </button>
            </div>

            {/* Instant Smart Book Finder */}
            <div className="relative mt-7 max-w-xl">
              <div className="glass-panel flex items-center gap-2 rounded-2xl p-2">
                <Search className="ml-2.5 h-5 w-5 shrink-0 text-cyan-400" />
                <input
                  value={quickQuery}
                  onChange={(e) => setQuickQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && quickQuery.trim()) {
                      open3DLibraryWithQuery(quickQuery);
                    }
                  }}
                  placeholder='Try "Introduction to Java Programming", ISBN, or Author...'
                  className="w-full bg-transparent px-2 py-2 text-sm text-white placeholder-slate-400 outline-none"
                />
                <button
                  onClick={() => open3DLibraryWithQuery(quickQuery)}
                  className="shrink-0 rounded-xl bg-cyan-500/20 px-4 py-2 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/30"
                >
                  Find in 3D
                </button>
              </div>

              {quickResults.length > 0 && (
                <div className="glass-panel-strong absolute left-0 right-0 top-full z-30 mt-2 overflow-hidden rounded-2xl p-2">
                  {quickResults.map((book) => (
                    <div
                      key={book.bookId}
                      className="flex items-center justify-between gap-3 rounded-xl p-2.5 transition hover:bg-white/5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-white">
                          {book.title}
                        </p>
                        <p className="truncate text-xs text-slate-400">
                          {book.author} • Shelf {book.shelfId} • {book.rackId} •
                          Level {book.level}
                        </p>
                      </div>
                      <button
                        onClick={() => guideToBookIn3D(book.bookId)}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-cyan-400"
                      >
                        <Navigation className="h-3.5 w-3.5" />
                        Guide Me
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </motion.div>

          {/* Animated 3D Preview */}
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="landscape-hero-preview h-[320px] sm:h-[420px] lg:col-span-6"
          >
            <LandingHeroCanvas />
          </motion.div>
        </div>
      </section>

      {/* Library Statistics */}
      <section className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {[
            {
              label: 'Catalog Titles',
              value: stats.titles,
              icon: BookOpen,
              accent: 'text-cyan-400',
            },
            {
              label: 'Total Volumes',
              value: stats.totalCopies,
              icon: BookMarked,
              accent: 'text-sky-400',
            },
            {
              label: 'Available Now',
              value: stats.availableBooks,
              icon: Sparkles,
              accent: 'text-emerald-400',
            },
            {
              label: '3D Bookshelves',
              value: stats.shelves,
              icon: Layers,
              accent: 'text-indigo-400',
            },
            {
              label: 'Library Zones',
              value: stats.zones,
              icon: MapPin,
              accent: 'text-amber-400',
            },
            {
              label: 'Active Students',
              value: stats.students,
              icon: Users,
              accent: 'text-purple-400',
            },
          ].map((stat) => (
            <div
              key={stat.label}
              className="glass-panel rounded-2xl p-4 transition hover:border-cyan-400/35"
            >
              <stat.icon className={`h-5 w-5 ${stat.accent}`} />
              <p className="mt-3 font-display text-2xl font-bold text-white">
                {stat.value}
              </p>
              <p className="text-xs text-slate-400">{stat.label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Feature Highlights */}
      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="grid gap-5 md:grid-cols-3">
          {[
            {
              icon: Navigation,
              title: 'A* Autonomous 3D Book Guide',
              desc: 'An articulated 3D human guide computes collision-free paths around reading tables and shelves, illuminates a glowing blue route, and points directly to your book.',
            },
            {
              icon: Cpu,
              title: 'Playable Third-Person Exploration',
              desc: 'Use WASD or Arrow keys to walk freely, Shift to sprint, mouse drag to orbit, or switch to First-Person mode and inspect any bookshelf with a live 2D mini-map.',
            },
            {
              icon: ShieldCheck,
              title: 'Unified Student & Admin Twin',
              desc: 'Students track loans, reservations, and fines; Admins manage books, students, issue/return circulation, and edit 3D shelf layouts in real time.',
            },
          ].map((feat) => (
            <div
              key={feat.title}
              className="glass-panel rounded-2xl p-6 transition hover:border-cyan-400/35"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-300">
                <feat.icon className="h-5 w-5" />
              </div>
              <h3 className="mt-4 font-display text-lg font-semibold text-white">
                {feat.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">
                {feat.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Featured Books */}
      <section id="featured" className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-mono text-xs uppercase tracking-widest text-cyan-400">
              Most Searched & Borrowed
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold text-white sm:text-3xl">
              Featured Academic Textbooks
            </h2>
          </div>
          <button
            onClick={() => open3DLibraryWithQuery('')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-cyan-400 hover:text-cyan-300"
          >
            Browse all in 3D <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {featuredBooks.map((book) => (
            <div
              key={book.bookId}
              className="glass-panel group flex gap-4 rounded-2xl p-4 transition hover:border-cyan-400/40"
            >
              <BookCoverArtwork book={book} className="h-32 w-24 shrink-0" />
              <div className="flex min-w-0 flex-1 flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-md bg-cyan-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-cyan-300">
                      {book.department}
                    </span>
                    <span
                      className={`text-[11px] font-semibold ${
                        book.availableCopies > 0
                          ? 'text-emerald-400'
                          : 'text-amber-400'
                      }`}
                    >
                      {book.availableCopies}/{book.totalCopies} avail
                    </span>
                  </div>
                  <h3 className="mt-2 line-clamp-2 font-display text-sm font-semibold text-white">
                    {book.title}
                  </h3>
                  <p className="mt-0.5 truncate text-xs text-slate-400">
                    {book.author}
                  </p>
                </div>

                <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/10 pt-2.5">
                  <span className="font-mono text-[11px] text-slate-300">
                    {book.shelfId} • {book.rackId} • L{book.level}
                  </span>
                  <button
                    onClick={() => guideToBookIn3D(book.bookId)}
                    className="inline-flex items-center gap-1 rounded-lg bg-cyan-500/20 px-2.5 py-1.5 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500 hover:text-slate-950"
                  >
                    <Navigation className="h-3 w-3" />
                    Guide Me
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Recently Added Books */}
      <section id="recent" className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="mb-6">
          <p className="font-mono text-xs uppercase tracking-widest text-indigo-400">
            Fresh Catalog Acquisitions
          </p>
          <h2 className="mt-1 font-display text-2xl font-bold text-white sm:text-3xl">
            Recently Added Books
          </h2>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {recentBooks.map((book) => (
            <div
              key={book.bookId}
              className="glass-panel flex items-center justify-between gap-4 rounded-2xl p-4 transition hover:border-indigo-400/40"
            >
              <div className="flex min-w-0 items-center gap-3.5">
                <BookCoverArtwork
                  book={book}
                  compact
                  className="h-20 w-14 shrink-0"
                />
                <div className="min-w-0">
                  <p className="truncate font-display text-sm font-semibold text-white">
                    {book.title}
                  </p>
                  <p className="truncate text-xs text-slate-400">{book.author}</p>
                  <p className="mt-1 font-mono text-[11px] text-indigo-300">
                    Shelf {book.shelfId} • Pos {book.position}
                  </p>
                </div>
              </div>
              <button
                onClick={() => guideToBookIn3D(book.bookId)}
                className="shrink-0 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-cyan-400/50 hover:text-cyan-300"
              >
                Locate
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Footer / Portal Strip */}
      <footer className="mt-12 border-t border-white/10 bg-slate-950/70 py-8">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 text-xs text-slate-400 sm:flex-row sm:px-6">
          <div className="flex items-center gap-2">
            <Boxes className="h-4 w-4 text-cyan-400" />
            <span className="font-display font-semibold text-slate-200">
              LIBRAVERSE
            </span>
            <span>— Smart 3D College Library Management System</span>
          </div>
          <div className="flex items-center gap-4">
            <button
              onClick={() => setActiveView('library3d')}
              className="hover:text-cyan-300"
            >
              3D Library
            </button>
            <button
              onClick={() =>
                session?.role === 'student'
                  ? setActiveView('student')
                  : openAuthModal('student')
              }
              className="hover:text-cyan-300"
            >
              Student Login
            </button>
            <button
              onClick={() =>
                session?.role === 'admin'
                  ? setActiveView('admin')
                  : openAuthModal('admin')
              }
              className="hover:text-indigo-300"
            >
              Admin Login
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
