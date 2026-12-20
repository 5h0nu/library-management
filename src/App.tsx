import React, { Suspense, lazy } from 'react';
import { AuthModal } from './components/auth/AuthModal';
import { LandingPage } from './components/landing/LandingPage';
import { LibraryProvider, useLibrary } from './context/LibraryContext';

const VirtualLibraryView = lazy(() =>
  import('./components/library3d/VirtualLibraryView').then((m) => ({
    default: m.VirtualLibraryView,
  }))
);

const StudentDashboard = lazy(() =>
  import('./components/student/StudentDashboard').then((m) => ({
    default: m.StudentDashboard,
  }))
);

const AdminDashboard = lazy(() =>
  import('./components/admin/AdminDashboard').then((m) => ({
    default: m.AdminDashboard,
  }))
);

const ViewFallback: React.FC = () => (
  <div className="flex h-screen w-screen flex-col items-center justify-center bg-[#060b16] text-slate-200">
    <div className="h-10 w-10 animate-spin rounded-full border-2 border-cyan-500/20 border-t-cyan-400" />
    <p className="mt-3 font-mono text-xs text-cyan-300">
      Loading LIBRAVERSE module...
    </p>
  </div>
);

const AppShell: React.FC = () => {
  const { activeView } = useLibrary();

  return (
    <>
      <Suspense fallback={<ViewFallback />}>
        {activeView === 'landing' && <LandingPage />}
        {activeView === 'library3d' && <VirtualLibraryView />}
        {activeView === 'student' && <StudentDashboard />}
        {activeView === 'admin' && <AdminDashboard />}
      </Suspense>
      <AuthModal />
    </>
  );
};

export function App() {
  return (
    <LibraryProvider>
      <AppShell />
    </LibraryProvider>
  );
}

export default App;
