# WorkLog

WorkLog is a personal, local-first work journal for Ubuntu 24.04 and Windows. It keeps quick notes, timed tasks, and breaks together in a daily timeline. The desktop app uses Tauri 2, Rust, and React. It runs offline and stores the journal in SQLite.

## Features

- **Quick Capture** opens the workday controls from the top-panel menu, an application shortcut, or the dashboard. Choose **Start task** to enter a task name and press **Enter** to start its timer. Press **Esc** to hide the window and keep your draft.
- **Workday tracking** records sessions, up to two concurrent task timers, and breaks. The toolbar shows live time worked, and Quick Capture also shows time spent on breaks and how many you’ve completed.
- **Journal** lets you browse by date, search activities and references, and filter by category. You can edit entries and time ranges or add them after the fact.
- **Daily review** lets you add notes and mark a day reviewed. Editing the day’s records flags it for another look. Review reminders are configurable.
- **Local data controls** include SQLite backup and restore, CSV export, editable categories, reference prefixes such as `NCR`, and light and dark themes.

## Build from source

### Ubuntu 24.04

Use Ubuntu 24.04, Node.js 24 with npm, and the stable Rust toolchain. Install the system dependencies below. [Install Rust](https://rustup.rs/) · [Tauri Linux prerequisites](https://v2.tauri.app/start/prerequisites/)

```bash
sudo apt update
sudo apt install build-essential curl wget file pkg-config libssl-dev \
  libwebkit2gtk-4.1-dev libayatana-appindicator3-dev libxdo-dev librsvg2-dev
```

From the repository root, install the JavaScript dependencies and start the desktop app in a graphical session.

```bash
npm ci
npm run tauri dev
```

### Build and install the Debian package

```bash
npm run tauri build -- --bundles deb
```

Tauri writes the package under `src-tauri/target/release/bundle/deb/`. Build on Ubuntu 24.04 for your target architecture. [Tauri Debian packaging](https://v2.tauri.app/distribute/debian/)

For the 0.2.25 amd64 build, run the following from the repository root. If you are upgrading, choose **Quit WorkLog** from the tray first.

```bash
sudo apt install ./src-tauri/target/release/bundle/deb/WorkLog_0.2.25_amd64.deb
```

Open **WorkLog** from Applications or run `worklog` in a terminal.

### Windows setup executable

Build on x64 Windows with Node.js 24, Rust's x86_64 MSVC toolchain, the Visual Studio C++ Build Tools, and WebView2. [Tauri Windows prerequisites](https://v2.tauri.app/start/prerequisites/) · [Tauri Windows installer](https://v2.tauri.app/distribute/windows-installer/)

```powershell
npm ci
npm test
npm run tauri build
```

Tauri uses `src-tauri/tauri.windows.conf.json` on Windows and writes the per-user NSIS `*-setup.exe` under `src-tauri/target/release/bundle/nsis/`. The manual **Build WorkLog for Windows** GitHub Actions workflow runs the same core tests and uploads the setup executable as a workflow artifact.

## Everyday use

1. Select **Start day**, then **Start task** and enter what you are working on. Starting a task or a break also opens a session if needed.
2. To run another task alongside the first, select **Start second task**. Quick Capture shows a warning that the first timer will keep running. Use **Stop task** beside either task to finish its timer.
3. Select **Take break** to stop any running tasks and begin a break. **End break** finishes the break, and **End day** closes the session and any running timers.
4. Use the pencil in the Workday card to correct session times, or the trash icon to remove a finished session. Use the timeline’s **+** to add a past activity or break and enable **Set end time** to record a range.
5. Select **Review day** to write a note and mark the day reviewed. Use **Reopen day** when you want to return to it.

To adjust an activity, click its pencil in the timeline and type into **Start time** or **End time**. In 12-hour mode, choose **AM** or **PM** beside the time.

Select **By activity** in the timeline to see the total in hours and minutes for matching descriptions, categories, and references on the selected date. Expand a group to see and edit its entries. Totals include running timers, count overlapping ranges within a group once, and skip untimed notes.

**Time worked** totals sessions that started on the selected date, subtracting recorded breaks. The live total pauses during a break and stays available in the toolbar while you scroll. Overlapping time counts once, and overnight sessions appear on the date they started. Use the sidebar button in the toolbar to collapse or expand the full left column.

Quick Capture shows the workday, running tasks, and totals. **Start task** and **Start second task** open the task form. The break duration includes an ongoing break, and the completed count updates when it ends. With a workday open and no task running, choose **Take break**. When two tasks are running, **Manage running tasks** in the tray opens Quick Capture so you can stop either timer.

Choose **Open dashboard** at the top of Quick Capture to return to the journal. Your draft is ready to resume when you reopen Quick Capture.

Set up **Automatic category rules** under **Settings → Categories** and save your changes. WorkLog checks rules from top to bottom and uses the first enabled match for an active category. Patterns match literal text regardless of case and can use **Starts with**, **Ends with**, or **Contains**. For example, put **Ends with** `meeting` above **Contains** `testing` and assign each rule a category you use. `Project testing meeting` then matches the first rule.

Rules start empty. With no match, Quick Capture uses your usual default or remembered category. Choose a category or **No category** to override a suggestion for an entry. Deactivating a category pauses its rules until you reactivate it.

To pick up a task you finished today, open **Start task** and choose **Recent tasks → Use task** to fill in its name, category, and reference. Set **Started**, then press **Start task** or **Enter**. From the Quick Capture overview, **Recent tasks → Start again** starts a timer immediately. **By activity** totals the matching time blocks on each day.

When starting a task in Quick Capture, choose **Now**, **15 minutes ago**, or **Custom time** under **Started**. An earlier start extends the current work session when needed. If it overlaps a recorded break, correct that break or choose a later start.

Choose **Switch task** below a running task in Quick Capture to select it. If another task is running, you can select it too. Type the next task or choose **Recent tasks → Use task** to fill in the form. Set **Started**, then save to end the selected timers and start the new task at the same time. Unchecked timers keep running. Canceling leaves the timers as they were.

**Task reminders** are enabled by default under **Settings → Reminders**. The default interval is 5 minutes. Set **Task reminder interval** to change how long WorkLog waits before asking **What are you working on?**, and how often it repeats. Select **Start task** or **Take break** from the notification. WorkLog checks every 15 seconds while it is open and waits for a full idle interval after a task or break ends.

**Running task check** is also enabled by default. Set **Task check interval** to change when each running task prompts **Still working on this task?**. The default is 60 minutes. **Keep working** starts a new reminder interval from your confirmation. **Switch task** opens Quick Capture with that timer selected. The timer ends when you save the switch. If you take no action, WorkLog checks again after the chosen interval. Both interval fields accept 1 to 180 minutes. Changes apply using the existing timer, idle period, or last reminder as the starting point.

**Lunch reminder** defaults to **1:00 PM** in your computer’s local time during an open workday. Change the time or turn it off under **Settings → Reminders**. It appears at most once a day, within five minutes of the scheduled time, and skips breaks that overlap that time. Choose **Take break** in the notification to start your break at that moment.

In the dashboard, **Ctrl+N** opens Quick Capture and **Ctrl+F** focuses journal search. Closing the dashboard hides it by default. Change **Minimize to tray** in Settings to use the dock, or select **Quit WorkLog** to stop the app.

## Ubuntu desktop integration

- **Tray** uses the Ubuntu AppIndicators extension. The Applications launcher and `worklog --quick-add` also open WorkLog. The session D-Bus routes launcher actions to the running instance. [Tauri system tray](https://v2.tauri.app/learn/system-tray/) · [Tauri single instance](https://v2.tauri.app/plugin/single-instance/)
- **Wayland shortcuts** can be configured under **Settings → Keyboard → View and Customize Shortcuts → Custom Shortcuts**. Set the command to `/usr/bin/worklog --quick-add`. GNOME controls window focus and placement, so click Quick Capture if it opens without keyboard focus. On X11, configure the shortcut in **WorkLog → Settings → Quick Capture**. [Tauri global hotkey platform support](https://github.com/tauri-apps/global-hotkey#platforms-supported)
- **Review reminders** use the Linux notification service. **Open Dashboard** opens the corresponding daily review, and **Snooze** schedules another alert. A restart or resume can deliver a missed reminder up to three hours after its scheduled time on the same date.

## Windows desktop integration

Right-click the WorkLog tray icon to open Quick Capture, the dashboard, or Settings. Configure a global keyboard shortcut under **Settings → Quick Capture** and enable **Launch at login** under **Settings → General**.

Reminders appear in a WorkLog window. Use **Keep working** or **Switch task** for a running task check, **Start task** or **Take break** for a task reminder, **Take break** for lunch, and **Open Dashboard** or **Snooze** for a daily review.

Use a disposable Windows account or VM for the smoke test.

- Install the setup executable. Check the tray, global shortcut, launch at login, and opening Quick Capture from a second launch.
- Start a task, start and end a break, and open **Send test** under **Settings → Reminders**.
- Backdate a task by more than the task check interval and check **Keep working** and **Switch task**. Set the lunch time a few minutes ahead and check **Take break**. Set a daily review reminder for an unreviewed day and check **Snooze** and **Open Dashboard**.
- Use the Data settings to back up, export, and restore the test journal.

## Journal data

The database is typically at `~/.local/share/io.worklog.desktop/worklog.sqlite3` on Ubuntu or `%APPDATA%\io.worklog.desktop\worklog.sqlite3` on Windows. The current location is shown under **Settings → Data**, where you can back up the journal, restore a snapshot, or export entries as CSV. Backups include work sessions and database preferences. WorkLog migrates a backup to the current schema before restoring it.

## Project layout and tests

- `src/` contains the React and TypeScript dashboard and Quick Capture UI, styled with Tailwind CSS.
- `src-tauri/src/` contains the Rust desktop integration and Tauri commands.
- `src-tauri/core/` contains the SQLite store, migrations, workday calculations, and tests.

```bash
npm test
npm run build
cargo fmt --all --manifest-path src-tauri/Cargo.toml -- --check
```

The test suite covers journal entries, workday totals, reviews, reminders, database migrations, backup and restore, and CSV export.

To check recent-task prefilling in Quick Capture, build the Linux binary and run the desktop test below. It uses a temporary journal and requires `xvfb`, `xauth`, `xdotool`, `dbus-run-session`, `python3-gi`, and `gir1.2-atspi-2.0`.

```bash
/usr/bin/python3 tests/quick_capture_recent.py src-tauri/target/release/worklog
```

### GNOME and Wayland smoke test

- [ ] Launch the installed app and confirm that today’s timeline opens. Try Quick Capture from the tray, Applications launcher, and desktop shortcut. Verify that a second launch opens the existing app.
- [ ] Confirm Quick Capture opens with the workday controls. Choose **Start task**, enter `NCR 2456 - Test the issue`, and press Enter twice. Verify that one timer starts with its reference. Confirm that an unsaved task draft survives **Esc**.
- [ ] Start a second task and verify the warning and both independent timers. Stop one task, take a break from the dashboard, then end the day. Check worked time, break duration, and completed breaks in Quick Capture. Edit the session and verify the total updates.
- [ ] Scroll to the end of a long timeline with the mouse wheel and keyboard in both a maximized and a small window. Check that the toolbar stays visible and further scrolling leaves the last entry in place.
- [ ] Search and filter the journal, edit categories, and review a day. Confirm that a later edit flags the day for review.
- [ ] Check theme, time format, tray behavior, and launch at login. Send a test notification, then schedule a review reminder to verify its dashboard and snooze actions.
- [ ] Back up the journal, export entries to CSV, and try cancelling and confirming a restore with test data.
