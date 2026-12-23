# TeleDrive Android — 3 Storage Modes

This project is the existing TeleDrive app updated with three ways to store files:

1. **Saved Messages (MTProto)** — existing personal Telegram account login using API ID, API Hash and phone number. This remains the route for larger files.
2. **Private Channel (Bot API)** — create a private channel, add your bot as an administrator with permission to post messages, and enter the channel ID plus bot token.
3. **Bot Chat (Bot API)** — start a conversation with your bot and enter the private chat ID plus bot token.

## Important Telegram limitations

- Telegram Bot API `sendDocument` currently supports uploads up to 50 MB per file.
- Bot API `getFile` downloads are limited to 20 MB for the hosted Bot API. Larger downloads need a different supported route or a self-hosted Bot API server.
- The Bot API does not provide a general chat-history listing endpoint. This implementation records metadata for files uploaded through TeleDrive; it does not automatically index every old message in a channel or bot chat.
- Telegram does not promise unlimited storage or permanent availability. This app must not be marketed as guaranteed unlimited storage.
- Bot tokens are stored in this device's browser/WebView localStorage in this prototype. Anyone with access to the device/app data may be able to extract the token. Do not use a valuable bot token until a secure backend/token vault is implemented.

## Build

The Android build script in `android/build.sh` expects a configured Android SDK, Java toolchain, and npm dependencies. Install dependencies with `npm install`, then configure the environment variables documented in the script and run:

```bash
bash android/build.sh
```

The script writes `public/TeleDrive.apk`. An APK has not been built or device-tested as part of this source change.

## Required setup

### Private Channel
1. Create a private Telegram channel.
2. Create a bot using `@BotFather`.
3. Add the bot as a channel administrator with permission to post messages.
4. Obtain the numeric channel ID (often starts with `-100`).
5. In TeleDrive, choose **Connect Bot or Private Channel**, select **Private Channel Storage**, and enter the bot token and channel ID.

### Bot Chat
1. Create a bot using `@BotFather`.
2. Open the bot in Telegram and press **Start**.
3. Obtain your personal chat ID using a trusted method.
4. In TeleDrive, select **Telegram Bot Chat Storage**, then enter the token and chat ID.

### Saved Messages
Use the existing **Connect Telegram** flow and follow the login prompts.

## Scope of this update

The three connection choices and basic upload/download handling are wired into the existing app. This is a prototype integration and needs dependency install, typecheck, Android build, CORS/network validation on Android WebView, and real Telegram account/channel testing before production release.
