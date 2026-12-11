// Shows a freshly generated scan key plus the iPhone Shortcuts setup that uses it.
// The API only returns a scan key once, so this is the user's one chance to copy it.
// Pressing Done records that setup is finished (POST /tasks/:id/tag-linked): the
// task then shows "Waiting for first scan" until a scan comes in.
import { useState } from 'react';
import { api } from '../lib/api.js';

// Shared iCloud shortcut: on install it asks for the NFC tag and the scan key,
// then POSTs to the deployed /scan endpoint with the Bearer header.
const SHORTCUT_URL = 'https://www.icloud.com/shortcuts/bec1b9669460450386e32b8e491b99c6';

export default function ScanKeySetup({ taskId, taskName, scanKey, onDone }) {
  const [copied, setCopied] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function finish() {
    setBusy(true);
    setError(null);
    try {
      await api(`/tasks/${taskId}/tag-linked`, { method: 'POST' });
      onDone();
    } catch (err) {
      setError(`Couldn’t finish setup: ${err.message}`);
      setBusy(false);
    }
  }

  async function copy(label, text) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
    } catch {
      setCopied(null);
    }
  }

  return (
    <section>
      <p className="eyebrow">Key generated</p>
      <h2 style={{ marginTop: 0 }}>Save this key</h2>
      <p className="hint" style={{ marginBottom: 10 }}>
        For <strong>{taskName}</strong>
      </p>
      <div className="key">
        <code>{scanKey}</code>
        <button className="link-button" onClick={() => copy('key', scanKey)}>
          {copied === 'key' ? 'Copied' : 'Copy'}
        </button>
      </div>
      <p className="hint">For security, this key is shown once. Copy it before leaving.</p>

      <div className="step">
        <span className="num">1</span>
        <span>Copy the key above, then add the Task Focuser shortcut.</span>
      </div>
      <a className="btn light" href={SHORTCUT_URL} target="_blank" rel="noreferrer">
        Add shortcut
      </a>
      <div className="step">
        <span className="num">2</span>
        <span>When asked, scan your NFC tag and paste the scan key.</span>
      </div>
      <div className="step">
        <span className="num">3</span>
        <span>If needed, turn on the automation in the dropdown below NFC Tag.</span>
      </div>
      <div className="step">
        <span className="num">4</span>
        <span>Rename the shortcut so you can tell which task it completes.</span>
      </div>
      <div className="step">
        <span className="num">5</span>
        <span>Tap the tag to complete the task.</span>
      </div>
      {error && <div className="error" role="alert">{error}</div>}
      <button className="btn" disabled={busy} onClick={finish}>
        {busy ? 'Saving…' : 'Done'}
      </button>
    </section>
  );
}
