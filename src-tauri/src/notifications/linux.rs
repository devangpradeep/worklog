use std::future::Future;

use futures_lite::future::or;
use notify_rust::{Hint, Notification, NotificationResponse};
use tauri::AppHandle;

use super::Prompt;

pub(super) async fn show_prompt_until(
    _app: &AppHandle,
    prompt: Prompt,
    expires: impl Future<Output = ()> + Send + 'static,
) -> Result<impl Future<Output = Option<String>> + Send + 'static, String> {
    let body = prompt
        .body
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;");
    let mut builder = Notification::new();
    builder
        .appname("WorkLog")
        .summary(prompt.title)
        .body(&body)
        .icon("worklog")
        .hint(Hint::DesktopEntry("WorkLog".into()))
        .hint(Hint::SuppressSound(!prompt.sound));
    for button in prompt.buttons {
        builder.action(button.id, &button.label);
    }
    if prompt.sound {
        builder.hint(Hint::SoundName("message-new-instant".into()));
    }
    let notification = builder
        .show_async()
        .await
        .map_err(|error| error.to_string())?;
    Ok(async move {
        let mut selected = None;
        let waiting = async {
            let _ = notification
                .wait_for_action_async(|response| {
                    selected = match response {
                        NotificationResponse::Default => Some("default".into()),
                        NotificationResponse::Action(name) => Some(name.into()),
                        _ => None,
                    };
                })
                .await;
        };
        or(expires, waiting).await;
        notification.close_async().await;
        selected
    })
}
