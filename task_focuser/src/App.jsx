import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth/AuthProvider.jsx';
import LoginPage from './pages/LoginPage.jsx';
import ProfileSetupPage from './pages/ProfileSetupPage.jsx';
import TodayPage from './pages/TodayPage.jsx';
import AddTaskPage from './pages/AddTaskPage.jsx';
import ConnectTagPage from './pages/ConnectTagPage.jsx';
import AccountPage from './pages/AccountPage.jsx';
import TasksPage from './pages/TasksPage.jsx';
import TaskDetailPage from './pages/TaskDetailPage.jsx';
import PastTasksPage from './pages/PastTasksPage.jsx';

function Loading() {
  return (
    <main className="page">
      <p className="hint center" style={{ marginTop: '40vh' }}>Loading…</p>
    </main>
  );
}

// Routes that need a logged-in user with a profile.
function RequireUser() {
  const { status, error, reload, signOut } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <Loading />;
  // Remember where they were going (e.g. a task link from a notification).
  if (status === 'signed_out') return <Navigate to="/login" replace state={{ from: location }} />;
  if (status === 'no_profile') return <ProfileSetupPage />;
  if (status === 'error') {
    return (
      <main className="page">
        <div className="brand">Task Focuser</div>
        <div className="error" role="alert" style={{ marginTop: 72 }}>Couldn't load your profile: {error}</div>
        <button className="btn" onClick={reload}>Try again</button>
        <button className="btn text" onClick={signOut}>Log out</button>
      </main>
    );
  }
  return <Outlet />;
}

function LoginRoute() {
  const { status } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <Loading />;
  if (status !== 'signed_out') return <Navigate to={location.state?.from ?? '/'} replace />;
  return <LoginPage />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginRoute />} />
          <Route element={<RequireUser />}>
            <Route path="/" element={<TodayPage />} />
            <Route path="/tasks" element={<TasksPage />} />
            <Route path="/tasks/new" element={<AddTaskPage />} />
            <Route path="/tasks/past" element={<PastTasksPage />} />
            <Route path="/tasks/:id" element={<TaskDetailPage />} />
            <Route path="/connect-tag" element={<ConnectTagPage />} />
            <Route path="/account" element={<AccountPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
