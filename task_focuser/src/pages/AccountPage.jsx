// Profile summary, phone reminder (ntfy) setup, and sign out.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider.jsx';
import { api } from '../lib/api.js';
import { initials } from '../lib/tasks.js';
import BottomNav from '../components/BottomNav.jsx';

// Walks someone who has never used ntfy through subscribing to their new topic.
// The topic is only ever shown here, right after it's generated.
function NtfySetup({ topic, server, onDone }) {
  const [copied, setCopied] = useState(false);
  const [test, setTest] = useState(null); // null, 'sending', 'sent' or an error message
  const customServer = server !== 'https://ntfy.sh';

  async function copy() {
    try {
      await navigator.clipboard.writeText(topic);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  async function sendTest() {
    setTest('sending');
    try {
      await api('/me/test-notification', { method: 'POST' });
      setTest('sent');
    } catch (err) {
      setTest(`Couldn't send it: ${err.message}`);
    }
  }

  return (
    <section>
      <p className="eyebrow">Your notification topic</p>
      <div className="key">
        <code>{topic}</code>
        <button className="link-button" onClick={copy}>{copied ? 'Copied' : 'Copy'}</button>
      </div>
      <p className="hint">
        This is the only time it’s shown. It works like a password: anyone who has it can read your reminders, so
        don’t share it.
      </p>

      <div className="step">
        <span className="num">1</span>
        <span>
          Install the free <strong>ntfy</strong> app on your phone from the App Store or Google Play.{' '}
          <a className="link-button" href="https://docs.ntfy.sh/subscribe/phone/" target="_blank" rel="noreferrer">
            Download links
          </a>
        </span>
      </div>
      <div className="step">
        <span className="num">2</span>
        <span>Open ntfy and tap <strong>+</strong> to subscribe to a topic.</span>
      </div>
      <div className="step">
        <span className="num">3</span>
        <span>
          Paste your topic into the topic name.{' '}
          {customServer ? (
            <>Turn on “Use another server” and enter <code>{server}</code>.</>
          ) : (
            <>Leave the server as ntfy.sh.</>
          )}{' '}
          Tap <strong>Subscribe</strong>.
        </span>
      </div>
      <div className="step">
        <span className="num">4</span>
        <span>On iPhone, tap <strong>Allow</strong> when ntfy asks to send notifications.</span>
      </div>
      <div className="step">
        <span className="num">5</span>
        <span>Check it works: send a test, and a notification should appear on your phone.</span>
      </div>

      <button className="btn light" disabled={test === 'sending'} onClick={sendTest}>
        {test === 'sending' ? 'Sending…' : test === 'sent' ? 'Send another test' : 'Send a test notification'}
      </button>
      {test === 'sent' && (
        <p className="hint center" role="status">Sent. If nothing arrives, check the topic matches exactly.</p>
      )}
      {test && test !== 'sending' && test !== 'sent' && <div className="error" role="alert">{test}</div>}
      <button className="btn" onClick={onDone}>Done</button>
    </section>
  );
}

function PhoneReminders() {
  const { profile, setProfile } = useAuth();
  const [setup, setSetup] = useState(null); // { topic, server } right after generating
  const [confirmNew, setConfirmNew] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function generate() {
    setBusy(true);
    setError(null);
    try {
      const res = await api('/me/ntfy-topic', { method: 'POST' });
      setProfile(res.profile);
      setSetup({ topic: res.ntfy_topic, server: res.ntfy_server });
      setConfirmNew(false);
    } catch (err) {
      setError(`Couldn't set up phone reminders: ${err.message}`);
    } finally {
      setBusy(false);
    }
  }

  if (setup) return <NtfySetup topic={setup.topic} server={setup.server} onDone={() => setSetup(null)} />;

  if (!profile.has_ntfy_topic) {
    return (
      <div className="card">
        <strong style={{ fontSize: 14 }}>Not set up yet</strong>
        <p className="hint">
          Task Focuser sends reminders to your phone through <strong>ntfy</strong>, a free notification app. No
          account needed: we’ll make you a private topic (like a channel only you know about) and show you how
          to connect it.
        </p>
        {error && <div className="error" role="alert">{error}</div>}
        <button className="btn" style={{ marginBottom: 0 }} disabled={busy} onClick={generate}>
          {busy ? 'Setting up…' : 'Set up phone reminders'}
        </button>
      </div>
    );
  }

  return (
    <div className="card">
      <strong style={{ fontSize: 14 }}>Notification topic</strong>{' '}
      <span className="tag">Configured</span>
      <p className="hint">Reminders are sent to your private topic in the ntfy app.</p>
      {confirmNew ? (
        <>
          <p className="hint">
            <strong>Make a new topic?</strong> Your current topic stops getting reminders, and you’ll need to
            subscribe to the new one in ntfy (you can unsubscribe from the old one).
          </p>
          {error && <div className="error" role="alert">{error}</div>}
          <button className="btn" disabled={busy} onClick={generate}>{busy ? 'Making…' : 'Make a new topic'}</button>
          <button className="btn text" style={{ margin: 0 }} disabled={busy} onClick={() => setConfirmNew(false)}>
            Cancel
          </button>
        </>
      ) : (
        <p className="hint">
          New phone, or lost your topic?{' '}
          <button className="link-button" onClick={() => setConfirmNew(true)}>Set up again</button>
        </p>
      )}
    </div>
  );
}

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
      <PhoneReminders />

      <hr className="rule" />
      <button className="btn light" onClick={signOut}>Log out</button>
      <p className="hint center" style={{ marginTop: 28 }}>Task Focuser</p>
      <BottomNav />
    </main>
  );
}
