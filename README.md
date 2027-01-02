# Murasaki Kiroku

Your personal record of growth. Set your tasks for the month, mark them every day, and keep your streak.

| Page | What it's for |
|---|---|
| Home | Today's date, progress ring, tasks, streak and recent activity. **Minimum Day** swaps your tasks for the smaller versions you chose |
| Calendar | A heatmap of every day; choose one to see what you did. **Day**, **Week** and **Month** show your schedule |
| Goals | **Daily tasks** with a category and difficulty, **Big goals** broken into milestones and steps, **Plan the week** with your backlog, and **Challenges** for the month, which count by themselves |
| Journal | A page a day, a weekly review and a monthly summary |
| Garden | A pixel art garden that wakes up as you focus, with an album of earlier months |
| Memories | **On this day** looks back a month, three months, six months and every year. **Letters** to yourself stay sealed until the day you choose. **Photos** and a **Vision board** keep private pictures |
| Music | Garden sounds made in the browser (stream, rain, wind, crickets, koto notes) and your own YouTube links. Open it from Garden or Focus |
| Statistics | Your consistency score, patterns in your own records, planned against actual time, and completion by day, week, month, category, difficulty and weekday |
| Achievements | Badges at 3, 7, 14, 30, 60 and 100 days, and **Milestones** such as 100 hours of Study, with a note once you reach them |
| Settings | Your name, six themes, phone reminders, backups and your account |

**Focus mode** shows one task and a timer, or sprints of 15 + 5, 25 + 5, 45 + 5, 60 + 10 and 90 + 15 minutes. You can start something new that is just for today; finishing it can cover a missed daily task, and missing it never costs the streak. The background can be the garden or your own pictures, which stay in your browser and are never uploaded. The time you focus is saved. Pauses and rests don't count, and leaving the page pauses the timer. You can also add time by hand in the calendar's **Day** view.

**The garden** starts dark each month and wakes in 14 parts over 20 hours of focus. Only the focus timer grows it, and it is worked out from your saved sessions, so nothing extra is stored. Tap a part to see which session woke it. Each firefly is a day of your streak, up to 30. In summer and autumn the old tree turns green, then orange. The picture was made with AI for this project.

**Music** is off until you press play. The garden sounds are made in code, so there are no audio files or licences. YouTube links play in YouTube's own player, in its privacy-enhanced mode: only the video or playlist id is saved, the player stays visible, and YouTube is contacted only when you play a link.

**The consistency score** covers the last 30 days: tasks done (50), days with at least half your tasks done (25), scheduled things done (15) and weekly goals reached (10). A part with too little behind it is left out and the others share its weight. It appears after 7 days.

**Patterns** need 21 days, and only appear when a difference is clearly larger than your usual ups and downs. They are worked out in your browser; nothing is sent anywhere.

**Plans** are for anything outside your daily tasks: once, every week or every month, on any date up to five years ahead. Missing one never hurts your streak; finishing one can help it (see the rules).

**The backlog** holds things you want to do without a date. Drag one onto a day, or press Plan. A backlog item or goal step that you schedule stays linked to its plan: finish either and both are done, delete the plan and it goes back to waiting, miss it and you can plan it again. Missing any of it never hurts your streak.

**Time blocking** is optional. Give a task a time for one day, every day or weekdays, drag it to move it, or let the site suggest free times. Overlaps give a warning. A time never changes a task's status or your streak, and its reminder appears on the page while the site is open, or on your phone with phone reminders on. No database update is needed.

**Phone reminders** reach a device even when the site is closed: in the evening if tasks are left, in the morning with the day’s list, once a week with the plans ahead, and before anything scheduled at a time. In Settings, choose how long before (from the start to 2 days), and a second, earlier reminder for plans. One item can have its own reminder, or none. Turn them on in Settings on each device. On iPhone, add the site to your Home Screen first. Messages are encrypted, so Apple, Google and Mozilla deliver them without being able to read them. Signing out ends them on that device.

**Backups** are one zip file, made in your browser and sent nowhere else: a readable journal, a table of every task on every day, your pictures, and `record.json` with everything the site has saved. The file isn't encrypted. There is no restore button yet.

## Rules

- Each day resets at 12 am IST.
- Each plan you finish on its own day covers one daily task you missed, for up to half of that day's tasks. A covered task still counts as not done in your percentages. This applies from 2 January 2027.
- A daily task can repeat every day, on chosen weekdays, or be just for today. A change counts from that day on.
- You get 2 skips a month. A skip freezes your streak; without one, a missed day resets it.
- You can also plan 2 rest days a month, and 2 holidays a year of 3 to 14 days, from the Calendar. For exams, mark single days or a whole period, up to 30 days a year. All of these freeze your streak without using a skip, stay out of your percentages and turn off reminders for daily tasks. Each must be chosen before the day begins. Finish everything anyway and the day counts as usual.
- When a missed day ends a streak of 3 days or more, you can repair it the next day: finish every task and spend 25 minutes on the focus timer, in one go or several. Your streak comes back once both are done. This works once a month, and the missed day still counts as missed in your percentages.
- A task left "On it" for more than 2 hours becomes Delayed. You can still finish it that day.

Built with React, Vite, [Astryx](https://www.npmjs.com/package/@astryxdesign/core), Three.js and Supabase.

## Accounts and access

- **Login:** email and password through Supabase Auth, with email confirmation and password reset. This site never stores passwords.
- **Access:** row level security in the database gives each person their own records and nobody else's. Signed-out visitors get nothing. See [the migration](supabase/migrations/20261231000000_records.sql).
- **Photos:** kept in a private Supabase bucket, in a folder only their owner can open. They never have a public link. Before upload, each one is made smaller, which also removes its location details. The limit is 300 photos each, and deleting the account deletes them.
- **Letters:** the site hides a letter until its day. It is saved like the rest of your journal, so this is a promise to yourself and not encryption.
- **Sensitive actions:** changing the password or deleting the account asks for the current password. Deletion is also checked by the database.

## Set it up

You need Node.js 22 or later and a free [Supabase](https://supabase.com) project.

1. In Supabase, open **SQL Editor**, run every file in [supabase/migrations](supabase/migrations), oldest first. If your site is already set up, run only the newer files you haven't run yet: [journal and settings](supabase/migrations/20270101000000_journal_settings.sql), then [photos](supabase/migrations/20270102000000_photos.sql), then [reminders](supabase/migrations/20270103000000_reminders.sql) after the steps below. They keep your existing data and are safe to run twice.
2. Under **Authentication**, in the email sign-in settings, keep **Confirm email** on and set the minimum password length to 10. Turn on **Secure password change**.
3. Under **Authentication > URL Configuration**, set the Site URL to your site's address. Add these redirect URLs:
   - `http://localhost:5173/**`
   - your site's address followed by `**`
4. Copy `.env.example` to `.env.local`. Fill in your project URL and **publishable** key. Never use the secret or `service_role` key: the build refuses it.
5. Run `npm install`, then `npm run dev`.

**Email limits:** Supabase's built-in email only reaches members of your Supabase team, about 2 messages an hour. Before other people sign up, add your own email provider under **Authentication > SMTP**.

## Set up phone reminders

Reminders are optional. Everything else works without them.

1. In Supabase, open **Edge Functions**, choose **Deploy a new function**, then **Via Editor**. Replace the code with [this file](supabase/functions/remind/index.ts), name it and deploy it. The last part of its web address must match the one in the SQL file below (`quick-function` for this project); renaming a function later doesn't change its address.
2. In that function's settings, turn **Verify JWT** off. The function has its own check: it only answers the schedule in your database, which holds a random secret.
3. In **SQL Editor**, run [the reminders update](supabase/migrations/20270103000000_reminders.sql). With your own copy, change the two addresses marked in it first. Then run [the plans update](supabase/migrations/20270104000000_reminder_plans.sql).

You don't need to copy any keys. Supabase gives the function its server key, and the function makes its own signing key on the first run. To change the sender, edit the `sender` folder, run `npm run build:sender` and deploy the new file.

## Put it online

The **Deploy** workflow builds the site for GitHub Pages. It only runs when you start it.

1. In the repository, open **Settings > Pages** and choose **GitHub Actions** as the source.
2. Under **Settings > Secrets and variables > Actions > Variables**, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.
3. Open **Actions > Deploy** and choose **Run workflow**.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Runs the site on your computer. Press G to see the 12-column grid. |
| `npm test` | Tests the streak rules, and the access rules on a real Postgres database. |
| `npm run build` | Builds the site into `dist`. |
| `npm run build:sender` | Makes the reminders function from the `sender` folder. |
| `npm run build:artifact` | Builds the version that runs as a private Claude page. |

`tests/fake-supabase.mjs` is a stand-in for trying the login pages without a Supabase project. Never use it for a live site.
