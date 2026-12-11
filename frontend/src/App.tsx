import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useSession } from './api/hooks';
import type { User } from './api/types';
import { ErrorNote } from './components/ui';
import { Landing } from './views/Landing';
import { SetPassword } from './views/SetPassword';

const Workspace = lazy(() => import('./Workspace'));

function Waiting() {
  return (
    <p role="status" className="grid min-h-dvh place-items-center text-sm text-muted">
      Loading estateHQ
    </p>
  );
}

function Home({ user }: { user: User | undefined }) {
  if (!user) return <Landing />;
  return (
    <Suspense fallback={<Waiting />}>
      <Workspace user={user} />
    </Suspense>
  );
}

export function App() {
  const session = useSession();
  if (session.isPending) return <Waiting />;
  if (session.error) {
    return (
      <div className="mx-auto grid min-h-dvh max-w-md place-content-center p-6">
        <ErrorNote message={session.error.message} onRetry={() => void session.refetch()} />
      </div>
    );
  }
  const user = session.data?.user;
  return (
    <Routes>
      <Route path="/set-password" element={<SetPassword />} />
      <Route path="/*" element={<Home user={user} />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
