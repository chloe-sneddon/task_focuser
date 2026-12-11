// Shown until the user has set up phone reminders (GET /me's has_ntfy_topic):
// without an ntfy topic the reminder job has nowhere to send, so reminders are
// silently dropped. Links to the setup on Account.
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider.jsx';

export default function PhoneSetupBanner() {
  const { profile } = useAuth();
  if (!profile || profile.has_ntfy_topic) return null;
  return (
    <div className="banner" role="status">
      <span>Reminders won’t reach your phone yet.</span>
      <Link className="link-button" to="/account">Set up →</Link>
    </div>
  );
}
