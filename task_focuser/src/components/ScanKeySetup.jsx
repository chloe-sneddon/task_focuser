// Shows a freshly generated scan key plus the iPhone Shortcuts setup that uses it.
// The API only returns a scan key once, so this is the user's one chance to copy it.
import { useState } from 'react';
import { apiBaseUrl } from '../lib/api.js';

export default function ScanKeySetup({ taskName, scanKey, onDone }) {
  const [copied, setCopied] = useState(null);
  const scanUrl = `${apiBaseUrl}/scan`;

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
        <span>Open Shortcuts → Automation → NFC and scan your tag.</span>
      </div>
      <div className="step">
        <span className="num">2</span>
        <span>
          Add “Get Contents of URL” and use the scan endpoint:{' '}
          <button className="link-button" onClick={() => copy('url', scanUrl)}>
            {scanUrl} {copied === 'url' ? '(copied)' : '(copy)'}
          </button>
        </span>
      </div>
      <div className="step">
        <span className="num">3</span>
        <span>
          Set method to <code>POST</code> and add the header <code>Authorization</code> ={' '}
          <code>Bearer &lt;scan key&gt;</code>.
        </span>
      </div>
      <div className="step">
        <span className="num">4</span>
        <span>Turn off “Ask Before Running”. Tap the tag to complete the task.</span>
      </div>
      <button className="btn" onClick={onDone}>Done</button>
    </section>
  );
}
