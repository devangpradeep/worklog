use std::{collections::HashMap, future::Future, time::Duration};

use chrono::{Local, Utc};
use serde::Serialize;
use tauri::{async_runtime::JoinHandle, AppHandle, Manager};
use tokio::sync::oneshot;
use worklog_core::{
    LunchReminder, Reminder, TaskCheckAction, TaskCheckReminder, TaskReminder, TrackingAction,
};

use crate::desktop::{self, CaptureMode, DashboardRoute, Desktop};

#[cfg(target_os = "linux")]
mod linux;
#[cfg(windows)]
pub mod windows;

#[cfg(target_os = "linux")]
use linux::show_prompt_until;
#[cfg(windows)]
use windows::show_prompt_until;

#[derive(Clone, Serialize)]
struct ReminderButton {
    id: &'static str,
    label: String,
}

#[derive(Clone, Serialize)]
struct Prompt {
    title: &'static str,
    body: String,
    buttons: Vec<ReminderButton>,
    #[serde(skip)]
    sound: bool,
}

impl Prompt {
    fn new(title: &'static str, body: impl Into<String>, sound: bool) -> Self {
        Self {
            title,
            body: body.into(),
            buttons: Vec::new(),
            sound,
        }
    }

    fn button(mut self, id: &'static str, label: impl Into<String>) -> Self {
        self.buttons.push(ReminderButton {
            id,
            label: label.into(),
        });
        self
    }
}

#[derive(Clone, Copy, PartialEq, Eq, Hash)]
enum TrackingPrompt {
    Idle,
    Task(i64),
}

type PendingPrompts = HashMap<TrackingPrompt, (oneshot::Sender<()>, JoinHandle<()>)>;

fn show_tracking_prompt<F>(
    pending: &mut PendingPrompts,
    key: TrackingPrompt,
    deliver: impl FnOnce(oneshot::Receiver<()>) -> F + Send + 'static,
) where
    F: Future<Output = ()> + Send + 'static,
{
    let previous = pending.remove(&key);
    let (cancel, cancelled) = oneshot::channel();
    let worker = tauri::async_runtime::spawn(async move {
        if let Some((cancel, worker)) = previous {
            let _ = cancel.send(());
            let _ = worker.await;
        }
        deliver(cancelled).await;
    });
    pending.insert(key, (cancel, worker));
}

async fn tracking_prompt_expiry(
    app: AppHandle,
    key: TrackingPrompt,
    sent_at: i64,
    mut cancelled: oneshot::Receiver<()>,
) {
    loop {
        let minutes = app.state::<Desktop>().db().ok().and_then(|db| {
            let settings = db.settings().ok()?;
            let tracking = db.tracking_state().ok()?;
            match key {
                TrackingPrompt::Idle => (settings.task_reminders_enabled
                    && tracking.session.is_some()
                    && tracking.tasks.is_empty()
                    && tracking.active_break.is_none())
                .then_some(settings.task_reminder_minutes),
                TrackingPrompt::Task(id) => (settings.task_checks_enabled
                    && tracking.tasks.iter().any(|task| task.id == id))
                .then_some(settings.task_check_minutes),
            }
        });
        let Some(minutes) = minutes else { return };
        let remaining = sent_at + i64::from(minutes) * 60_000 - Utc::now().timestamp_millis();
        if remaining <= 0
            || tokio::time::timeout(
                Duration::from_millis(remaining.min(1000) as u64),
                &mut cancelled,
            )
            .await
            .is_ok()
        {
            return;
        }
    }
}

async fn show_prompt(
    app: &AppHandle,
    prompt: Prompt,
    timeout: Duration,
) -> Result<impl Future<Output = Option<String>> + Send + 'static, String> {
    show_prompt_until(
        app,
        prompt,
        async move { tokio::time::sleep(timeout).await },
    )
    .await
}

pub fn start(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        let mut pending = PendingPrompts::new();
        loop {
            pending.retain(|_, (_, worker)| !worker.inner().is_finished());
            let result = app.state::<Desktop>().db().and_then(|mut db| {
                db.claim_reminder(Local::now())
                    .map_err(|error| error.to_string())
            });
            match result {
                Ok(Some(reminder)) => {
                    let handle = app.clone();
                    tauri::async_runtime::spawn(async move {
                        if let Err(error) = deliver(handle, reminder).await {
                            eprintln!("WorkLog could not deliver the daily reminder: {error}");
                        }
                    });
                }
                Ok(None) => {}
                Err(error) => eprintln!("WorkLog could not check reminders: {error}"),
            }
            let result = app.state::<Desktop>().db().and_then(|mut db| {
                db.claim_lunch_reminder(Local::now())
                    .map_err(|error| error.to_string())
            });
            match result {
                Ok(Some(reminder)) => {
                    let handle = app.clone();
                    tauri::async_runtime::spawn(async move {
                        if let Err(error) = deliver_lunch_reminder(&handle, &reminder).await {
                            eprintln!("WorkLog could not deliver the lunch reminder: {error}");
                        }
                    });
                }
                Ok(None) => {}
                Err(error) => eprintln!("WorkLog could not check the lunch reminder: {error}"),
            }
            let result = app.state::<Desktop>().db().and_then(|mut db| {
                db.claim_task_reminder(Utc::now().timestamp_millis())
                    .map_err(|error| error.to_string())
            });
            match result {
                Ok(Some(reminder)) => {
                    let handle = app.clone();
                    show_tracking_prompt(
                        &mut pending,
                        TrackingPrompt::Idle,
                        move |cancelled| async move {
                            if let Err(error) =
                                deliver_task_reminder(&handle, &reminder, cancelled).await
                            {
                                eprintln!("WorkLog could not deliver the task reminder: {error}");
                                let _ = handle.state::<Desktop>().db().and_then(|mut db| {
                                    db.retry_task_reminder(&reminder)
                                        .map_err(|error| error.to_string())
                                });
                            }
                        },
                    );
                }
                Ok(None) => {}
                Err(error) => eprintln!("WorkLog could not check task reminders: {error}"),
            }
            let result = app.state::<Desktop>().db().and_then(|mut db| {
                db.claim_task_checks(Utc::now().timestamp_millis())
                    .map_err(|error| error.to_string())
            });
            match result {
                Ok(reminders) => {
                    for reminder in reminders {
                        let handle = app.clone();
                        let key = TrackingPrompt::Task(reminder.task.id);
                        show_tracking_prompt(&mut pending, key, move |cancelled| async move {
                            if let Err(error) =
                                deliver_task_check(&handle, &reminder, cancelled).await
                            {
                                eprintln!(
                                    "WorkLog could not deliver the running task check: {error}"
                                );
                                let _ = handle.state::<Desktop>().db().and_then(|mut db| {
                                    db.retry_task_check(&reminder)
                                        .map_err(|error| error.to_string())
                                });
                            }
                        });
                    }
                }
                Err(error) => eprintln!("WorkLog could not check running tasks: {error}"),
            }
            // Re-evaluate civil time after suspension or timezone changes.
            tokio::time::sleep(Duration::from_secs(15)).await;
        }
    });
}

async fn deliver_lunch_reminder(app: &AppHandle, reminder: &LunchReminder) -> Result<(), String> {
    let current = app
        .state::<Desktop>()
        .db()?
        .lunch_reminder_is_current(reminder, Local::now())
        .map_err(|error| error.to_string())?;
    if !current {
        return Ok(());
    }
    let prompt = Prompt::new(
        "Time for lunch",
        "Take break ends any running task timers and starts your break.",
        reminder.sound,
    )
    .button("default", "Open WorkLog")
    .button("take-break", "Take break");
    let remaining = reminder.expires_at - Utc::now().timestamp_millis();
    let response = show_prompt(app, prompt, Duration::from_millis(remaining.max(0) as u64))
        .await?
        .await;
    match response.as_deref() {
        Some("default") => desktop::show_capture(app),
        Some("take-break") => {
            let result = app.state::<Desktop>().db().and_then(|mut db| {
                db.take_lunch_break(reminder, Local::now())
                    .map_err(|error| error.to_string())
            });
            match result {
                Ok(true) => desktop::changed(app),
                Ok(false) => {}
                Err(error) => eprintln!("WorkLog could not start the lunch break: {error}"),
            }
        }
        _ => {}
    }
    Ok(())
}

async fn deliver_task_check(
    app: &AppHandle,
    reminder: &TaskCheckReminder,
    cancelled: oneshot::Receiver<()>,
) -> Result<(), String> {
    let prompt = Prompt::new(
        "Still working on this task?",
        format!(
            "{}\nChoose Switch task to set when your next task started.",
            reminder.task.description
        ),
        reminder.sound,
    )
    .button("default", "Open WorkLog")
    .button("keep-working", "Keep working")
    .button("switch-task", "Switch task");
    let expires = tracking_prompt_expiry(
        app.clone(),
        TrackingPrompt::Task(reminder.task.id),
        reminder.sent_at,
        cancelled,
    );
    let response = show_prompt_until(app, prompt, expires).await?.await;
    let action = match response.as_deref() {
        Some("default") => {
            desktop::show_capture(app);
            return Ok(());
        }
        Some("keep-working") => TaskCheckAction::KeepWorking,
        Some("switch-task") => TaskCheckAction::SwitchTask,
        _ => return Ok(()),
    };
    let result = app.state::<Desktop>().db().and_then(|mut db| {
        db.answer_task_check(reminder, action, Utc::now().timestamp_millis())
            .map_err(|error| error.to_string())
    });
    match result {
        Ok(true) if matches!(action, TaskCheckAction::SwitchTask) => {
            desktop::show_switch_capture(app, reminder.task.id);
        }
        Ok(_) => {}
        Err(error) => eprintln!("WorkLog could not handle the running task check: {error}"),
    }
    Ok(())
}

async fn deliver_task_reminder(
    app: &AppHandle,
    reminder: &TaskReminder,
    cancelled: oneshot::Receiver<()>,
) -> Result<(), String> {
    let prompt = Prompt::new(
        "What are you working on?",
        "Your workday is open and no task is running. Start a task or take a break.",
        reminder.sound,
    )
    .button("default", "Start task")
    .button("start-task", "Start task")
    .button("take-break", "Take break");
    let expires = tracking_prompt_expiry(
        app.clone(),
        TrackingPrompt::Idle,
        reminder.sent_at,
        cancelled,
    );
    let response = show_prompt_until(app, prompt, expires).await?.await;
    let Some(action) = response.as_deref() else {
        return Ok(());
    };
    let result = (|| {
        let desktop = app.state::<Desktop>();
        let mut db = desktop.db()?;
        if !db
            .task_reminder_is_current(reminder, Utc::now().timestamp_millis())
            .map_err(|error| error.to_string())?
        {
            return Ok(());
        }
        match action {
            "take-break" => {
                db.track(TrackingAction::StartBreak)
                    .map_err(|error| error.to_string())?;
                drop(db);
                desktop::changed(app);
            }
            "default" | "start-task" => {
                drop(db);
                desktop::show_capture_mode(app, CaptureMode::Task);
            }
            _ => {}
        }
        Ok::<(), String>(())
    })();
    if let Err(error) = result {
        eprintln!("WorkLog could not handle the task reminder: {error}");
    }
    Ok(())
}

async fn deliver(app: AppHandle, reminder: Reminder) -> Result<(), String> {
    let body = match reminder.entry_count {
        0 => "Add any missing activities and review your day.".into(),
        1 => "You have 1 activity today. Review your work before finishing.".into(),
        count => format!("You have {count} activities today. Review your work before finishing."),
    };
    let prompt = Prompt::new("WorkLog — Daily Review", body, reminder.sound)
        .button("default", "Open WorkLog")
        .button("review", "Open Dashboard")
        .button("snooze", format!("Snooze {} min", reminder.snooze_minutes));
    let response = show_prompt(&app, prompt, Duration::from_secs(3 * 60 * 60))
        .await?
        .await;
    let date = reminder.date;
    match response.as_deref() {
        Some("default" | "review") => open_review(&app, date),
        Some("snooze") => {
            let result = app.state::<Desktop>().db().and_then(|mut db| {
                db.snooze_reminder(&date, Local::now())
                    .map_err(|error| error.to_string())
            });
            if let Err(error) = result {
                eprintln!("WorkLog could not snooze the reminder: {error}");
            }
        }
        _ => {}
    }
    Ok(())
}

pub async fn test(app: AppHandle, sound: bool) -> Result<(), String> {
    let prompt = Prompt::new("WorkLog", "Daily review notifications will appear here.", sound)
        .button("default", "Open WorkLog")
        .button("review", "Open Dashboard");
    let response = show_prompt(&app, prompt, Duration::from_secs(60)).await?;
    tauri::async_runtime::spawn(async move {
        if response.await.is_some() {
            let handle = app.clone();
            let _ = app.run_on_main_thread(move || {
                desktop::show_dashboard(&handle, DashboardRoute::Journal)
            });
        }
    });
    Ok(())
}

fn open_review(app: &AppHandle, date: String) {
    let handle = app.clone();
    let _ = app.run_on_main_thread(move || {
        desktop::show_dashboard(&handle, DashboardRoute::Review { date })
    });
}
