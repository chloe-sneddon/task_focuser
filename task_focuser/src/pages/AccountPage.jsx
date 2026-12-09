// Profile summary and sign out.
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider.jsx';
import { initials } from '../lib/tasks.js';
import BottomNav from '../components/BottomNav.jsx';

export default function AccountPage() {
  const { profile, session, signOut } = useAuth();
  const email = profile.email ?? session?.user?.email;

  return (
    <main className="page with-nav">
      <Link className="back" to="/">← Back to Today</Link>
      <p className="eyebrow">Your workspace</p>
      <h1>Account</h1>

      <div className="task" style={{ alignItems: 'center', marginTop: 25 }}>
        <span className="avatar">{initials(profile)}</span>
        <div className="taskmain">
          <p className="taskname">{profile.first_name} {profile.last_name}</p>
          <div className="meta">
            @{profile.username}
            {email && <><br />{email}</>}
          </div>
        </div>
      </div>

      <h2>Phone reminders</h2>
      <div className="card">
        <strong style={{ fontSize: 14 }}>Notification topic</strong>
        <p className="hint" style={{ margin: '4px 0 10px' }}>{profile.ntfy_topic || 'No topic set'}</p>
        <span className="tag">{profile.ntfy_topic ? 'Configured' : 'Not configured'}</span>
      </div>
      <p className="hint">Reminder settings currently follow the topic configured during profile setup.</p>

      <hr className="rule" />
      <button className="btn light" onClick={signOut}>Log out</button>
      <p className="hint center" style={{ marginTop: 28 }}>Task Focuser</p>
      <BottomNav />
    </main>
  );
}
