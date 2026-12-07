# Discord daily check-in

This project has a public Golden Spatula site with a private Admin Panel and a separate, continuously running Discord worker. It uses the **existing Discord bot**. Players type the day's code in the configured Discord channel; the worker sends a verified embed and appends one row per player/day to the Google Sheet configured through `CHECKIN_GOOGLE_SHEET_ID`.

## Starplayer submissions

- In channel `1552725214868275261`, the worker posts a category dropdown for **Strategy & Tips**, **Engagement**, **Version Discussion**, and **Others**. The existing Creator bot's Vercel interaction endpoint opens the modal and records submissions; Discord sends that app's interactions to its configured HTTP endpoint rather than the Gateway worker. **Task Title** is required. **Task Date** defaults to today's date in Manila and can be changed to a past date using `YYYY-MM-DD`. The HTTPS link and file upload are individually optional, but at least one must be provided.
- The bot posts the submitted entry back to the channel. This preserves uploaded files beyond the temporary modal upload, and the entry's Discord message becomes its attachment link. The menu is pinned when the bot has **Manage Messages** permission.
- The dashboard's **Starplayer** section shows total submissions, unique players, category counts, per-player task completion, and both the task date and actual submission time. A category counts as finished for a player after their first submission; additional submissions still increase the submission total. This is submission progress, not a review or approval status.
- **SP Corner** has Submission Tracker, SP Profile, Top SP, and SP Comp views. SP Profile shows a card and Discord avatar for every current holder of the SP role `1374289001850081280`, including members without submissions. The cards are sorted by total submitted tasks, then completed categories. The worker pages through the Discord guild member list, refreshes the role roster every 15 minutes, and keeps the last complete roster if a sync fails. Enable **Server Members Intent** for the Discord app. Submission progress on cards and the Top SP ranking use recorded submissions; they are not award results. The worker imports all active and public archived posts from SP Comp forum `1432971588508319744` into the separate `StarplayerForumPosts` tab and refreshes it every five minutes and after forum activity. The dashboard displays post text, image attachments, tags, author, and a link back to Discord. Give the bot **View Channel** and **Read Message History** on that forum. The site shows the last complete sync and preserves it if a later sync fails.
- Entries go to the separate [Starplayer Google Sheet](https://docs.google.com/spreadsheets/d/1aYqwNCdicmFhsITN9pXQE7shDw8xDeVT-5RUkIL3QsI/edit). Share that Sheet with `GOOGLE_SERVICE_ACCOUNT_EMAIL` as **Editor** in both the Creator bot and the dashboard/worker projects. The bot creates `StarplayerSubmissions` and `StarplayerConfig` tabs and leaves other tabs alone. It adds Task Date and Task Title to existing sheets in place, preserving earlier submissions; older rows have blank values for fields added later. Set `STARPLAYER_GOOGLE_SHEET_ID` on the worker/dashboard only if the Sheet changes.
- Give the bot **View Channel**, **Send Messages**, **Embed Links**, **Attach Files**, and **Read Message History** in the submission channel. **Manage Messages** allows it to pin the dropdown.

## Dashboard

- Visitors see **SP Corner** and **Daily Check-In Status**. The status view shows the active day out of 15, today’s and total check-ins, message totals in the check-in channel, and named players who reached the Day 4, 7, and 15 consecutive streak milestones. It refreshes every minute. The public API never returns daily codes.
- **Admin Panel** requires the configured admin credentials. It contains Starplayer Summary, Daily Check-In controls, Staff Corner, Server Stats, Channel Check-List, and Community Summary. Starplayer Summary shows the submission totals, player progress, recent entries, and the Starplayer Sheet link. The public SP Corner shows aggregate submission progress without recent entries, submission links, or a sheet URL in its API response. Every private API checks a signed, HttpOnly session cookie, including direct API requests. Admin sessions last 12 hours.
- Edit the daily announcement and the verified reply: title, body, accent color, PNG/JPG/GIF/WebP image or PDF attachment up to 1 MB. Images show within the Discord embed; PDFs appear as a file below it. Files are stored in a `CheckinAssets` tab in the same Sheet.
- Edit each of the 15 run-day codes, the daily reset time, and the timezone before starting. The default Day 1 code is `MONDAY` regardless of the calendar weekday; change it if needed. Tokens such as `{day}`, `{code}`, `{daysLeft}`, `{streak}`, `{resetTime}`, `{timezone}` are replaced when sent. The daily code is always shown as a separate field in the prompt.
- Press **Start Day 1** after saving edits. Day 1 opens immediately; the worker posts the chosen Day 1 code within about 10 seconds while online. Each later day starts at the selected reset time in the selected timezone, regardless of what weekday you started. The event ends after 15 daily windows. The same dashboard can start a fresh run after the prior event ends.
- The top card shows the saved code accepted for the active run day. Use **Change today's code → Save code** there for a quick update, or edit the 15-day schedule and press **Save changes**. The bot updates the current announcement after syncing. The card shows `—` when no run is active. Reset-time edits take effect on the next local day; the timezone stays fixed while a run is active. Future replies use the latest template.
- **End current run** closes an active or scheduled run, stops accepting codes after the bot syncs, and keeps the run's recorded check-ins in the Sheet. Start a new run later; Day 1 restarts with the currently saved Day 1 code.
- Day 4, 7 and 15 consecutive check-ins get milestone congratulations. A missed day resets the streak. Codes are case-insensitive and each player can check in only once per day.

## Server statistics

- The same persistent worker collects new **member and bot message counts and voice time** across the configured Discord server. It never saves message text. Counts begin when the updated worker connects; readable channel history may be imported separately.
- The **SERVER STATS** dashboard tab shows totals, active members, daily activity, and per-member/per-channel breakdowns over the last 7 or 30 local days. The worker batches counts into `ServerStats` in the check-in Google Sheet about once per minute. A brief outage can lose the unsaved interval; a failed Sheet write is retried with the same row IDs to prevent double-counting.
- Set a report channel ID, daily or weekly frequency, and time in the dashboard. The first post waits for the next scheduled time. Weekly reports cover the preceding Monday–Sunday and post on Monday at the selected time in `CHECKIN_TIMEZONE` (default `Asia/Manila`); daily reports cover the preceding day. The report channel must grant **View Channel**, **Send Messages**, **Embed Links**, and **Read Message History**. Leave the channel ID empty to pause posts while retaining tracking.
- The worker also creates `ServerStatsConfig` in the same Sheet. Do not rename its columns. Deleting rows from `ServerStats` removes those counts from future dashboard views and reports.
- **Status, game activity, and invite attribution** need additional privileged Gateway intents and/or server permissions. This release does not show estimates for them.

## Community Summary

- Open the **COMMUNITY SUMMARY** tab to see the latest completed midweek (Monday–Wednesday) and whole-week (Monday–Sunday) reports, or browse prior weeks. A midweek report compares its current figures with the **previous full Monday–Sunday week**. The whole-week report compares the two full weeks.
- **Members** uses the server's approximate Discord member count at each reporting period's close, compared with the previous Sunday. Its target is the previous Sunday count plus 1%, rounded to a whole member. **Engagement** counts all messages captured by server statistics, including bots, in the period. Its target is last week's Monday–Sunday messages plus 3%, rounded to a whole message. Midweek shows how much remains to reach each weekly target; whole-week shows the final result.
- The worker collects member counts hourly and finalizes the prior day just after midnight in `CHECKIN_TIMEZONE` (default `Asia/Manila`). It creates `CommunityMemberSnapshots` in the **same** check-in Sheet. The tab updates when the worker writes a snapshot and a reporting period has closed. Keep the worker running and deploy the updated `Dockerfile.worker` service on Northflank along with the Vercel site. The dashboard and worker must use the same `CHECKIN_TIMEZONE` and Sheet.
- The worker reconstructs missing Wednesday/Sunday closing member counts from the server's `member-logs` join and leave messages back to August 2026 (`COMMUNITY_MEMBER_BACKFILL_FROM`, default `2026-08-01`). It uses the current Discord count as an anchor, stores only aggregate dated estimates, and labels them `Member logs estimate`. A missing event or a delayed log can affect the result; use a dated report for exact historical counts. `DISCORD_MEMBER_LOG_CHANNEL_ID` defaults to the server's member-logs channel (`1296159699145592913`). A worker restart after changing the backfill start date picks up missing dates without overwriting worker snapshots or confirmed historical totals. In **COMMUNITY SUMMARY → Add historical member totals**, enter confirmed Wednesday/Sunday closing totals, one `YYYY-MM-DD, count` per line. These replace estimates while preserving worker snapshots. Use the same reporting timezone, not Discord Insights' opt-in analytics member subset. Historical engagement is only available where the worker recorded or imported channel messages; inaccessible channels and worker downtime can leave gaps. The report navigation reaches up to three years back.

## Setup

1. Keep the Google Sheet **Restricted** and share it with `GOOGLE_SERVICE_ACCOUNT_EMAIL` as **Editor**. Ensure the service account has the Google Sheets API enabled. The app creates `Checkins`, `CheckinPrompts`, `CheckinConfig` and `CheckinAssets`; it does not touch other tabs.
2. Give the existing Discord bot **View Channel**, **Send Messages**, **Embed Links**, **Attach Files**, and **Read Message History** in the target channel. Enable **Message Content Intent** for its bot application in the Discord Developer Portal so ordinary text codes can be read.
3. Connect this repository to the `creator-checkin-bot` Vercel project. Use a public domain for the visitor site. Keep the Admin Panel API protected by its own credentials and signed cookie. If Vercel Authentication is enabled for the domain you use, visitors must pass Vercel login before they can see the public tabs.
4. Set `GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_PRIVATE_KEY`, `CHECKIN_GOOGLE_SHEET_ID`, `ADMIN_PASSWORD_HASH`, and `ADMIN_SESSION_SECRET` in the Vercel project's Production environment, then redeploy. Generate a unique 16-byte hex salt and the 32-byte scrypt hash as `salt:hash`; generate a separate random session secret at least 32 characters long. Never put the admin password, hash, or session secret in Git. Open the site, use **Admin sign-in**, and save your desired messages.
5. Create **one persistent Node.js 24 service** from this same repository, with start command `npm run worker`. Set `DISCORD_BOT_TOKEN`, `GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_PRIVATE_KEY`, `CHECKIN_GOOGLE_SHEET_ID`, `CHECKIN_CHANNEL_ID`, `CHECKIN_GUILD_ID`, and `CHECKIN_TIMEZONE` on the worker. The worker and dashboard must use the same Google Sheet. Do not run the worker in a Vercel Function; it needs a continuous Gateway connection.
6. Apply [`creator-bot-integration.patch`](creator-bot-integration.patch) to the separate Creator bot project and deploy its existing Vercel interaction endpoint. It keeps all Creator commands and adds handlers for this worker's Starplayer dropdown and modal. The Creator bot project must retain its `DISCORD_BOT_TOKEN`, `GOOGLE_SERVICE_ACCOUNT_EMAIL`, and `GOOGLE_PRIVATE_KEY` secrets. Its service account must have Editor access to the Starplayer Sheet. Leave the Discord application's Interactions Endpoint URL pointing to the Creator bot.
7. Wait for worker log `Check-in bot connected as …`. Press **Start Day 1** in the dashboard. Wait for the Day 1 prompt and your selected code in Discord. Type that code as a player: expect `DAY 1 - CHECK-IN VERIFIED`, 14 days left, and a new `Checkins` row. Test each Starplayer category with a link or file and confirm the row and dashboard count.

The existing creator bot deployment can remain in place. Reuse its Discord token and Google service account if they have access to the requested channel and Sheet. Keep credentials out of Git.

## Free persistent worker host (Northflank)

The Vercel dashboard and the Discord worker are separate processes. The Discord worker needs one continuously running instance; it does not need a public port. Northflank's Sandbox plan currently allows an always-on service within its monthly resource allowance.

1. Create a Northflank Sandbox account and link GitHub with access to `saintrey-lang/daily-check-in-bot`. Create a project and a **combined service** from `main`.
2. Choose **Dockerfile** as the build method and enter `Dockerfile.worker` as the Dockerfile path. Keep **one instance** and **no public ports**. The Dockerfile starts `npm run worker`; do not set the Next.js `npm start` command.
3. Add the eight runtime variables used on the old worker: `CHECKIN_CHANNEL_ID`, `CHECKIN_GOOGLE_SHEET_ID`, `CHECKIN_GUILD_ID`, `CHECKIN_TIMEZONE`, `DISCORD_BOT_TOKEN`, `GOOGLE_PRIVATE_KEY`, `GOOGLE_SERVICE_ACCOUNT_EMAIL`, and `STARPLAYER_GOOGLE_SHEET_ID`. Copy their values from the previous deployment or your secure credentials store. The worker and Vercel dashboard must point to the same check-in Sheet. Keep secrets out of Git.
4. Deploy and look for `Check-in bot connected as …`, followed by `Daily check-in prompt ready: Day …`. Send the current code in the check-in channel and confirm a reply and new Sheet row. Also check that server statistics resume. Keep exactly one worker online.

Messages missed while the worker was offline are not counted automatically. The current day's prompt is recovered when the worker reconnects. Check the host's usage against its free allowance; hosting plan limits can change.

## Local development

```bash
npm ci
cp .env.example .env
# Fill credentials in .env (the Next dashboard also reads it via dotenv in local Next development).
npm run dev
# In another terminal with the same .env file:
npm run worker
npm test
npm run typecheck
```

The worker can miss player messages while it is offline. Once it reconnects it posts any missing current-day announcement, and players can resend their codes. Run exactly one worker instance to avoid duplicate writes.
