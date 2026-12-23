# TeleDrive Pro — Firebase + Telegram MTProto Setup

Telegram Bot & Private Channel login has been completely removed as requested.
- **Storage:** Telegram Saved Messages (MTProto, up to 2 GB / 4 GB with Premium) + Local Mode.
- **Database:** Firebase Firestore (permanent cloud folders & metadata sync).
- **Zero Demo Data:** Starts clean with your real data only.

## 1. Setup Firebase (Free Spark Plan)
1. Open https://console.firebase.google.com/ and create a project.
2. Open **Build → Firestore Database → Create database** (start in test mode or paste `firestore.rules`).
3. Open **Project settings → General** and copy your **Project ID** and **Web API Key** (register a Web app `</>` if no key is shown).

## 2. Connect Inside App
1. Open **Firebase Sync** (sidebar or Settings) → paste **Project ID** & **Web API Key** → **Save & Test Firebase**.
2. Click **Connect Telegram** → enter **Name**, **API ID**, **API hash** (from https://my.telegram.org), and **Phone number**.
   - Your `API hash`, OTP code, and session stay strictly on your device.

## 3. Build Android APK
```bash
npm install
bash android/build.sh
```
Output: `public/TeleDrive.apk`.
