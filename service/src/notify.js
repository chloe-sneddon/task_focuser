// Phone notifications via ntfy (https://ntfy.sh): one HTTP POST per message,
// received by the free ntfy phone app subscribed to the same topic.
export const ntfyBaseUrl = () => (process.env.NTFY_BASE_URL || 'https://ntfy.sh').replace(/\/+$/, '');

// The web app's address, for links in notifications (e.g. https://app.example.com).
// Unset: notifications have no link.
const appUrl = (process.env.APP_URL ?? '').replace(/\/+$/, '');

// Link to a page of the web app, or undefined when APP_URL isn't set.
export const appLink = (path) => (appUrl ? `${appUrl}${path}` : undefined);

// click: URL opened when the notification is tapped.
// Published as JSON rather than with Title/Click headers: header values can't
// hold characters like emoji, which task names may contain.
export async function sendNotification({ topic, title, message, click }) {
  if (process.env.NOTIFY_DRY_RUN === 'true' || !topic) {
    console.log(`[notify${topic ? '' : ' (no topic)'}] ${title}: ${message}${click ? ` (${click})` : ''}`);
    return;
  }
  const res = await fetch(`${ntfyBaseUrl()}/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ topic, title, message, ...(click && { click }) }),
  });
  if (!res.ok) {
    throw new Error(`ntfy responded ${res.status}: ${await res.text()}`);
  }
}
