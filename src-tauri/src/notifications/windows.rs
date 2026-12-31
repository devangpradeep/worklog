use std::{
    future::Future,
    sync::{
        atomic::{AtomicU32, Ordering},
        Mutex,
    },
};

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
use tokio::sync::oneshot;
use windows_sys::Win32::{System::Diagnostics::Debug::MessageBeep, UI::WindowsAndMessaging::MB_OK};

use super::Prompt;

const WINDOW: &str = "reminders";
static NEXT_ID: AtomicU32 = AtomicU32::new(1);

#[derive(Clone, Serialize)]
pub struct ReminderCard {
    id: u32,
    #[serde(flatten)]
    prompt: Prompt,
}

struct Pending {
    card: ReminderCard,
    response: oneshot::Sender<Option<String>>,
}

#[derive(Default)]
struct Reminders(Mutex<Vec<Pending>>);

pub fn setup(app: &AppHandle) -> tauri::Result<()> {
    app.manage(Reminders::default());
    WebviewWindowBuilder::new(app, WINDOW, WebviewUrl::App("index.html?window=reminders".into()))
        .title("WorkLog reminders")
        .inner_size(440.0, 380.0)
        .min_inner_size(320.0, 230.0)
        .center()
        .always_on_top(true)
        .visible(false)
        .build()?;
    Ok(())
}

pub fn dismiss_window(window: &tauri::Window) -> bool {
    if window.label() != WINDOW {
        return false;
    }
    if let Ok(mut pending) = window.state::<Reminders>().0.lock() {
        pending.clear();
    }
    true
}

fn refresh(app: &AppHandle, announce: bool) -> tauri::Result<()> {
    let handle = app.clone();
    app.run_on_main_thread(move || {
        let Some(window) = handle.get_webview_window(WINDOW) else { return };
        let state = handle.state::<Reminders>();
        let has_prompts = match state.0.lock() {
            Ok(pending) => !pending.is_empty(),
            Err(_) => return,
        };
        let result = if has_prompts {
            window.emit("reminders-changed", ()).and_then(|_| {
                if !announce {
                    return Ok(());
                }
                window.show()?;
                window.unminimize()?;
                window.request_user_attention(Some(tauri::UserAttentionType::Informational))
            })
        } else {
            window.hide()
        };
        if let Err(error) = result {
            eprintln!("WorkLog could not update the reminders window: {error}");
        }
    })
}

fn remove(app: &AppHandle, id: u32) {
    if let Ok(mut pending) = app.state::<Reminders>().0.lock() {
        pending.retain(|item| item.card.id != id);
    }
}

pub(super) async fn show_prompt_until(
    app: &AppHandle,
    mut prompt: Prompt,
    expires: impl Future<Output = ()> + Send + 'static,
) -> Result<impl Future<Output = Option<String>> + Send + 'static, String> {
    if prompt
        .buttons
        .iter()
        .any(|button| matches!(button.id, "start-task" | "review"))
    {
        prompt.buttons.retain(|button| button.id != "default");
    }
    let sound = prompt.sound;
    let id = NEXT_ID.fetch_add(1, Ordering::Relaxed);
    let (response, receiver) = oneshot::channel();
    app.state::<Reminders>()
        .0
        .lock()
        .map_err(|error| error.to_string())?
        .push(Pending {
            card: ReminderCard { id, prompt },
            response,
        });
    if let Err(error) = refresh(app, true) {
        remove(app, id);
        return Err(error.to_string());
    }
    if sound {
        // Play the Windows system sound selected for MB_OK.
        unsafe { MessageBeep(MB_OK) };
    }
    let app = app.clone();
    Ok(async move {
        let action = futures_lite::future::or(
            async {
                expires.await;
                None
            },
            async { receiver.await.ok().flatten() },
        )
        .await;
        remove(&app, id);
        if let Err(error) = refresh(&app, false) {
            eprintln!("WorkLog could not update the reminders window: {error}");
        }
        action
    })
}

#[tauri::command]
pub fn reminder_cards(window: WebviewWindow) -> Result<Vec<ReminderCard>, String> {
    if window.label() != WINDOW {
        return Err("Open the WorkLog reminders window.".into());
    }
    let state = window.state::<Reminders>();
    let pending = state.0.lock().map_err(|error| error.to_string())?;
    Ok(pending.iter().map(|item| item.card.clone()).collect())
}

#[tauri::command]
pub fn answer_reminder(window: WebviewWindow, id: u32, action: Option<String>) -> Result<(), String> {
    if window.label() != WINDOW {
        return Err("Open the WorkLog reminders window.".into());
    }
    let state = window.state::<Reminders>();
    let mut pending = state.0.lock().map_err(|error| error.to_string())?;
    let index = pending.iter().position(|item| item.card.id == id)
        .ok_or("This reminder has expired.")?;
    if let Some(action) = &action {
        if !pending[index].card.prompt.buttons.iter().any(|button| button.id == action.as_str()) {
            return Err("Choose an action shown on the reminder.".into());
        }
    }
    let _ = pending.remove(index).response.send(action);
    Ok(())
}
