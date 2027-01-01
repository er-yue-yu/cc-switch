//! EYY new-api 登录会话的安全存储：系统钥匙串（Windows 凭据管理器 /
//! macOS Keychain / Linux Secret Service），不存明文密码，只存会话 JSON。

const SERVICE: &str = "cc-switch-eyy";
const ACCOUNT: &str = "newapi-session";

fn entry() -> Result<keyring::Entry, String> {
    keyring::Entry::new(SERVICE, ACCOUNT).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn newapi_session_save(session_json: String) -> Result<(), String> {
    entry()?
        .set_password(&session_json)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn newapi_session_load() -> Result<Option<String>, String> {
    match entry()?.get_password() {
        Ok(v) => Ok(Some(v)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

#[tauri::command]
pub fn newapi_session_clear() -> Result<(), String> {
    match entry()?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}
