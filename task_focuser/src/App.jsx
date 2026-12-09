import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth/AuthProvider.jsx';
import LoginPage from './pages/LoginPage.jsx';
import ProfileSetupPage from './pages/ProfileSetupPage.jsx';
import HomePage from './pages/HomePage.jsx';

// Pages that need a logged-in user with a profile.
function RequireUser({ children }) {
  const { status, error, reload, signOut } = useAuth();
  if (status === 'loading') return <p className="center muted">Loading…</p>;
  if (status === 'signed_out') return <Navigate to="/login" replace />;
  if (status === 'no_profile') return <ProfileSetupPage />;
  if (status === 'error') {
    return (
      <main className="card">
        <p className="error">Couldn't load your profile: {error}</p>
        <button onClick={reload}>Try again</button>
        <button className="link" onClick={signOut}>
          Log out
        </button>
      </main>
    );
  }
  return children;
}

function LoginRoute() {
  const { status } = useAuth();
  if (status === 'loading') return <p className="center muted">Loading…</p>;
  if (status !== 'signed_out') return <Navigate to="/" replace />;
  return <LoginPage />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginRoute />} />
          <Route
            path="/"
            element={
              <RequireUser>
                <HomePage />
              </RequireUser>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
