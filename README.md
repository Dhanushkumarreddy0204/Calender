# Calendar Notify

A calm, local-first calendar for planning your days. Create and organize events, switch between calendar views, set reminders, and move your schedule with iCalendar (`.ics`) files.

![Calendar Notify month view](docs/images/calendar-month.png)

## What you can do

- **Plan your way:** switch between month, week, day, and agenda views.
- **Manage events:** create, edit, and delete events, with an undo option after deletion.
- **Stay organized:** search event titles and descriptions, or filter by Work, Personal, Urgent, and General categories.
- **Schedule repeats:** set daily, weekly, monthly, or yearly recurrence, with an interval and an end date or occurrence count.
- **Get reminders:** see in-app reminders before events while the calendar page is open.
- **Import and export:** bring in supported `.ics` calendars or export a backup to move events between browsers and devices.
- **Choose your theme:** switch between light and dark appearance.
- **Optionally fill event details:** use a configured Gemini API key to fill fields from a natural-language description.

### Event editor

![Calendar Notify new event form](docs/images/event-editor.png)

## Get started

**Requirements:** Node.js 22 is recommended.

```bash
npm ci
npm run dev
```

Open the local URL printed by Vite. The app starts with a few example events; events you add are saved in your browser.

## Configure description filling (optional)

Manual event entry, search, and calendar import/export work without an API key. To enable **Fill from description**, create a `.env.local` file in the project root:

```dotenv
GEMINI_API_KEY=your_api_key
# Optional; uses the service default when omitted
GEMINI_MODEL=your_model
```

The browser sends the description to the app's same-origin `/api/parse-event` endpoint only when you choose **Fill**. Keep the key on the server: do not put it in a frontend variable or commit it to source control.

## Production

Build the app and start its Node server:

```bash
npm run build
npm start
```

The server serves the built app and the description-filling endpoint on the same origin. It listens on `0.0.0.0:3000` by default; configure `PORT` and `HOST` as needed. Static hosting supports the calendar features, but description filling requires the Node endpoint.

Use HTTPS when hosting beyond localhost. The description endpoint has instance-wide quota and concurrency limits; configure access controls at your hosting layer before exposing a deployment that uses a paid API key.

## Data and limitations

- Events, theme preferences, and delivered-reminder history are stored in the browser's local storage for the current origin. There is no account or cross-device sync; export an `.ics` file to back up or move events.
- Reminders appear while the page is active. Background or push notifications are not configured.
- Editing a repeating event edits the whole series.
- Import supports all-day events, local times, one-off UTC times, and simple repeat rules. Files with named time zones, recurrence exceptions, or advanced recurrence rules may include entries that are skipped; the import result reports skipped entries.

## Development checks

```bash
npm run typecheck
npm run build
```

## Tech stack

React 19 · TypeScript · Vite · date-fns
