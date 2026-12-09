# Task Focuser mobile wireframes

## Page plan

1. **Log in** — invite-only email and password sign-in, with validation and error feedback.
2. **Set up profile** — first and last name, username, and optional ntfy topic.
3. **Today** — daily progress, task list, All / To do / Completed filters, completion action, reminder time, and tag status. Empty and loading states are included.
4. **Add task** — task name, optional notification message, first reminder date/time, and repeat choice (none, daily, weekly, or custom days).
5. **Connect tag** — select a task, generate a scan key, then follow the iPhone Shortcuts NFC setup steps. Includes the no-tasks state.
6. **Account** — lightweight profile summary and sign out, shown as a sheet from Today rather than a new primary tab.

## Flow

`Log in → Set up profile (first login only) → Today → Add task → Scan key setup`

From Today, a task can be completed directly or linked to a tag. The Account sheet is available from the avatar. The main mobile navigation stays focused on Today; task creation is the prominent action.

## Scope notes

These are design wireframes, not new application routes. Task editing and profile editing are omitted because the current app/API does not provide those actions. The Account screen is a proposed lightweight surface for existing profile details and sign out.

Open `index.html` for the overview, or open an individual full-size mobile wireframe:

- [Log in](pages/login.html)
- [Profile setup](pages/profile-setup.html)
- [Today](pages/today.html)
- [Add task](pages/add-task.html)
- [Connect tag](pages/connect-tag.html)
- [Account](pages/account.html)

Each page includes representative form content and relevant feedback or alternate states where they affect the flow.
