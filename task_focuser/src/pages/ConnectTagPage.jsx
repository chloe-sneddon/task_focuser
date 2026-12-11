// Pick a task, generate a new scan key for it (POST /tasks/:id/scan-key), then
// show the Shortcuts setup. ?task=<id> preselects a task.
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import ScanKeySetup from '../components/ScanKeySetup.jsx';

export default function ConnectTagPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [tasks, setTasks] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [taskId, setTaskId] = useState(params.get('task') ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);

  useEffect(() => {
    api('/tasks').then(
      (rows) => {
        setTasks(rows);
        setTaskId((id) => (rows.some((t) => String(t.id) === id) ? id : String(rows[0]?.id ?? '')));
      },
      (err) => setLoadError(err.message),
    );
  }, []);

  const task = tasks?.find((t) => String(t.id) === taskId);

  async function generate() {
    setBusy(true);
    setError(null);
    try {
      const { scan_key } = await api(`/tasks/${taskId}/scan-key`, { method: 'POST' });
      setResult({ id: task.id, name: task.name, key: scan_key });
    } catch (err) {
      setError(`Couldn’t generate a key: ${err.message}`);
    } finally {
      setBusy(false);
    }
  }

  let body;
  if (loadError) {
    body = <div className="error" role="alert">Couldn't load your tasks: {loadError}</div>;
  } else if (tasks === null) {
    body = <p className="hint center">Loading tasks…</p>;
  } else if (tasks.length === 0) {
    body = (
      <>
        <div className="card">No tasks yet. Add a task first, then return here to connect its tag.</div>
        <Link className="btn" to="/tasks/new">Add a task</Link>
      </>
    );
  } else if (result) {
    // Done goes to the task's page, replacing this one in the history so Back
    // returns to wherever the user came from, not to the tag setup.
    body = <ScanKeySetup taskId={result.id} taskName={result.name} scanKey={result.key} onDone={() => navigate(`/tasks/${result.id}`, { replace: true })} />;
  } else {
    body = (
      <>
        <label className="field">
          <span>Task</span>
          <select className="input" value={taskId} onChange={(e) => setTaskId(e.target.value)}>
            {tasks.map((t) => (
              <option key={t.id} value={t.id}>{t.name}{t.active ? '' : ' (paused)'}</option>
            ))}
          </select>
        </label>
        <div className="card">Creating a new scan key disables any older key for this task.</div>
        {error && <div className="error" role="alert">{error}</div>}
        <button className="btn" disabled={busy || !task} onClick={generate}>
          {busy ? 'Generating…' : 'Generate scan key'}
        </button>
      </>
    );
  }

  return (
    <main className="page">
      <Link className="back" to="/">← Back to Today</Link>
      <p className="eyebrow">NFC setup</p>
      <h1>Connect a tag</h1>
      {result ? (
        <p className="muted">
          Connecting a tag to <strong>{result.name}</strong>.
        </p>
      ) : (
        <p className="muted">Choose a task, then connect its scan key to an NFC tag.</p>
      )}
      {body}
    </main>
  );
}
