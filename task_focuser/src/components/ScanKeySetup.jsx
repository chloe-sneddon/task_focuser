// Shows a freshly generated scan key plus the iPhone Shortcuts setup that uses it.
// The API only returns a scan key once, so this is the user's one chance to copy it.
import { useState } from 'react';

// Shared iCloud shortcut: on install it asks for the NFC tag and the scan key,
// then POSTs to the deployed /scan endpoint with the Bearer header.
const SHORTCUT_URL = 'https://www.icloud.com/shortcuts/7d979890d9d343949e22d660f02c24f2';

export default function ScanKeySetup({ taskName, scanKey, onDone }) {
  const [copied, setCopied] = useState(null);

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
        <span>Tap the tag to complete the task.</span>
      </div>
      <button className="btn" onClick={onDone}>Done</button>
    </section>
  );
}
