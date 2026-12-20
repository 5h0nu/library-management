import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  BookOpen,
  GraduationCap,
  Lock,
  Mail,
  ShieldCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { useLibrary } from '../../context/LibraryContext';

const AuthModalContent: React.FC<{ initialRole: 'student' | 'admin' }> = ({
  initialRole,
}) => {
  const {
    closeAuthModal,
    login,
    loginDemo,
    registerStudent,
    state,
    backendConnected,
    setActiveView,
  } = useLibrary();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [roleTab, setRoleTab] = useState<'student' | 'admin'>(initialRole);
  const [email, setEmail] = useState(
    initialRole === 'admin' ? 'admin@libraverse.edu' : 'student@libraverse.edu'
  );
  const [password, setPassword] = useState('libraverse123');
  const [name, setName] = useState('');
  const [usn, setUsn] = useState('');
  const [department, setDepartment] = useState('Computer Science');
  const [semester, setSemester] = useState(5);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'login') {
        const user = await login(email, password);
        setActiveView(user.role === 'admin' ? 'admin' : 'student');
      } else {
        await registerStudent({
          name,
          email,
          password,
          usn,
          department,
          semester,
        });
        setActiveView('student');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="landscape-modal-backdrop fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/80 p-3 backdrop-blur-md sm:p-4"
    >
          <motion.div
            initial={{ scale: 0.94, opacity: 0, y: 12 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.95, opacity: 0, y: 10 }}
            className="landscape-modal-card glass-panel-strong relative my-auto max-h-[calc(100dvh-1.5rem)] w-full max-w-md overflow-y-auto rounded-2xl p-5 sm:p-6"
          >
            <button
              onClick={closeAuthModal}
              aria-label="Close login modal"
              className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="mb-5 flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 shadow-lg shadow-cyan-500/25">
                <BookOpen className="h-5 w-5 text-white" />
              </div>
              <div>
                <h2 className="font-display text-xl font-bold text-white">
                  {mode === 'login' ? 'LIBRAVERSE Access' : 'Student Registration'}
                </h2>
                <p className="text-xs text-slate-400">
                  {backendConnected
                    ? 'Connected to MySQL 8 + Express Session Auth'
                    : 'Local Session Mode (Start Express server for MySQL)'}
                </p>
              </div>
            </div>

            {mode === 'login' && (
              <div className="mb-4 grid grid-cols-2 gap-2 rounded-xl bg-slate-900/70 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setRoleTab('student');
                    setEmail('student@libraverse.edu');
                    setError('');
                  }}
                  className={`flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-semibold transition ${
                    roleTab === 'student'
                      ? 'bg-cyan-500/20 text-cyan-300 ring-1 ring-cyan-400/40'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <GraduationCap className="h-4 w-4" />
                  Student Portal
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRoleTab('admin');
                    setEmail('admin@libraverse.edu');
                    setError('');
                  }}
                  className={`flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-semibold transition ${
                    roleTab === 'admin'
                      ? 'bg-indigo-500/20 text-indigo-300 ring-1 ring-indigo-400/40'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <ShieldCheck className="h-4 w-4" />
                  Admin Console
                </button>
              </div>
            )}

            {error && (
              <div className="mb-4 flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5">
              {mode === 'register' && (
                <>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-300">
                      Full Name
                    </label>
                    <input
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Ananya Verma"
                      className="w-full rounded-xl border border-white/10 bg-slate-900/80 px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-cyan-400"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-300">
                        USN / Roll No
                      </label>
                      <input
                        required
                        value={usn}
                        onChange={(e) => setUsn(e.target.value)}
                        placeholder="1LV24CS055"
                        className="w-full rounded-xl border border-white/10 bg-slate-900/80 px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-cyan-400"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-300">
                        Semester
                      </label>
                      <select
                        value={semester}
                        onChange={(e) => setSemester(Number(e.target.value))}
                        className="w-full rounded-xl border border-white/10 bg-slate-900/80 px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-400"
                      >
                        {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => (
                          <option key={sem} value={sem}>
                            Sem {sem}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-300">
                      Department
                    </label>
                    <select
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      className="w-full rounded-xl border border-white/10 bg-slate-900/80 px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-400"
                    >
                      {state.departments.map((d) => (
                        <option key={d.departmentId} value={d.name}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  University Email
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@libraverse.edu"
                    className="w-full rounded-xl border border-white/10 bg-slate-900/80 py-2.5 pl-10 pr-3.5 text-sm text-white outline-none transition focus:border-cyan-400"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                  <input
                    type="password"
                    required
                    minLength={4}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-white/10 bg-slate-900/80 py-2.5 pl-10 pr-3.5 text-sm text-white outline-none transition focus:border-cyan-400"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 py-2.5 text-sm font-semibold text-white shadow-lg shadow-cyan-500/25 transition hover:brightness-110 disabled:opacity-60"
              >
                {submitting
                  ? 'Authenticating...'
                  : mode === 'login'
                    ? `Sign In as ${roleTab === 'admin' ? 'Admin' : 'Student'}`
                    : 'Create Student Account'}
              </button>
            </form>

            {mode === 'login' && (
              <div className="mt-4 border-t border-white/10 pt-4">
                <p className="mb-2 text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  Instant Demo Access
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      void loginDemo('student').then(() =>
                        setActiveView('student')
                      );
                    }}
                    className="rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-xs font-medium text-cyan-200 transition hover:bg-cyan-500/20"
                  >
                    Demo Student
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void loginDemo('admin').then(() => setActiveView('admin'));
                    }}
                    className="rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-3 py-2 text-xs font-medium text-indigo-200 transition hover:bg-indigo-500/20"
                  >
                    Demo Admin
                  </button>
                </div>
              </div>
            )}

            <div className="mt-4 text-center text-xs text-slate-400">
              {mode === 'login' ? (
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setEmail('');
                    setPassword('');
                    setError('');
                  }}
                  className="inline-flex items-center gap-1.5 text-cyan-400 hover:text-cyan-300"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  New student? Register university ID
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError('');
                  }}
                  className="text-cyan-400 hover:text-cyan-300"
                >
                  Already registered? Back to Sign In
                </button>
              )}
            </div>
          </motion.div>
        </motion.div>
  );
};

export const AuthModal: React.FC = () => {
  const { authModalOpen, authDefaultRole } = useLibrary();

  return (
    <AnimatePresence>
      {authModalOpen && (
        <AuthModalContent key={authDefaultRole} initialRole={authDefaultRole} />
      )}
    </AnimatePresence>
  );
};
