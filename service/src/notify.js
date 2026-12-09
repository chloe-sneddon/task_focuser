// Phone notifications via ntfy (https://ntfy.sh): one HTTP POST per message,
// received by the free ntfy phone app subscribed to the same topic.
export async function sendNotification({ topic, title, message }) {
  if (process.env.NOTIFY_DRY_RUN === 'true' || !topic) {
    console.log(`[notify${topic ? '' : ' (no topic)'}] ${title}: ${message}`);
    return;
  }
  const base = process.env.NTFY_BASE_URL || 'https://ntfy.sh';
  const res = await fetch(`${base}/${encodeURIComponent(topic)}`, {
    method: 'POST',
    headers: { Title: title },
    body: message,
  });
  if (!res.ok) {
    throw new Error(`ntfy responded ${res.status}: ${await res.text()}`);
  }
}
