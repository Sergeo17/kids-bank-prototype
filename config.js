// Centsible Kids app settings. Nothing secret lives here — these are public IDs.
// The family bank API (Cloudflare Tunnel → Proxmox).
export const API_URL = 'https://api.centsiblekids.com';
// Sign in with Apple (web). Set these once the Apple Developer Services ID exists.
// APPLE_CLIENT_ID is the Services ID (e.g. com.centsiblekids.web), not the App ID.
export const APPLE_CLIENT_ID = '';
// Must exactly match a Return URL registered on that Services ID.
// Leave empty to use this page's own address.
export const APPLE_REDIRECT_URI = 'https://app.centsiblekids.com/';
// Google sign-in (stopgap beside Apple). The Web client ID from Google Cloud Console; public, not a secret.
// Authorized JavaScript origins there: https://app.centsiblekids.com, https://sergeo17.github.io, http://localhost:5173
export const GOOGLE_CLIENT_ID = '410887084920-lhikav76rslq27roh9u1rcefbva9dtok.apps.googleusercontent.com';
export const APP_VERSION = 17;
