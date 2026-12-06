# Calendar Notify

A local-first personal calendar with month, week, day, and agenda views. Events, theme preferences, and delivered reminder history are stored in the current browser. Export an iCalendar file to back up or move calendar events.

## Development

Install dependencies with `npm ci` and run `npm run dev`. Open the local URL shown by Vite. Node.js 22 is recommended.

Manual scheduling, search, and calendar import/export work without a provider key. To enable description filling, set `GEMINI_API_KEY` in `.env.local` or in the server environment. You can optionally set `GEMINI_MODEL`. The browser sends the description only when you use **Fill**. The same-origin endpoint sends it to the configured service.

## Production

Run `npm run build` followed by `npm start`. The Node server serves the build and the description endpoint on the same origin. It reads `PORT` (default 3000) and `HOST` (default `0.0.0.0`). Use HTTPS when hosting outside localhost. Static hosting supports calendar features with the exception of description filling, which needs the Node endpoint.

The description endpoint has an instance-wide quota and concurrency cap. Configure access controls at your hosting layer before exposing a paid key for a private deployment. Rotate a key previously distributed in a public frontend bundle.

## Calendar behavior

- Reminders appear in the app before the event starts when the page is active. No background push delivery is configured.
- Repeating events support daily, weekly, monthly, or yearly schedules, with optional intervals and end dates or occurrence counts. Editing a repeated event edits the series.
- Import supports all-day events, local times, one-off UTC times, and simple repeat rules. Files using named time zones, recurrence exceptions, or advanced recurrence rules may contain unsupported entries. The import result reports skipped entries.
- Events are stored on the current browser origin. To move them between browsers or devices, use **Export .ics** and **Import .ics**.

Use `npm run typecheck` and `npm run build` to verify the source.
