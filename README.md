# Social Preview Generator (Playwright Sample)

A minimal web app that shows how to use Playwright to extract Open Graph metadata from any URL, render a social-style preview card, and return a PNG screenshot of that card via an Express API.

![Screenshot](public/app-screenshot.png)

## Features
- Input a URL, validate, and call a backend endpoint to generate a preview.
- Playwright loads the page, extracts OG metadata with sensible fallbacks, then renders a local `/preview-card` template.
- Screenshots the preview (1200×630 PNG) and returns it as base64 alongside the metadata.
- UI displays the image, metadata list, error/loading states, and a download button.

## Requirements
- Node.js 18+ recommended
- npm (or another Node package manager)
- Local network access to the target URLs you enter

## Setup
```bash
npm install
npx playwright install chromium
```

## Run (Local Browser)
```bash
npm start
# then open http://localhost:3000
```

## Remote vs Local Browser

By default, the server launches a local Playwright Chromium browser. To connect to a remote Playwright service, set `USE_REMOTE_BROWSER=true` and provide the base `PLAYWRIGHT_SERVICE_URL` (the app will append required query params).

Environment variables:
- `USE_REMOTE_BROWSER` – When `true`, connect to remote Playwright; otherwise launch locally.
- `PLAYWRIGHT_SERVICE_URL` – Remote Playwright WS base URL (required when `USE_REMOTE_BROWSER=true`).
- `PLAYWRIGHT_SERVICE_ACCESS_TOKEN` – Bearer token for remote Playwright services.
- `REMOTE_OS` – Optional override for remote OS. Allowed: `linux` (default), `windows`.
- `REMOTE_BROWSER` – Optional override for remote browser. Allowed: `chromium` (default), `firefox`, `webkit`.

When `USE_REMOTE_BROWSER=true`, the server automatically appends mandatory query parameters to `PLAYWRIGHT_SERVICE_URL`:
- `os` – Uses `REMOTE_OS` or defaults to `linux`.
- `browser` – Uses `REMOTE_BROWSER` or defaults to `chromium`.

### Examples (PowerShell on Windows)
```powershell
# Remote with defaults (linux + chromium)
$env:USE_REMOTE_BROWSER="true"
$env:PLAYWRIGHT_SERVICE_URL="wss://<region>.api.playwright.microsoft.com/playwrightworkspaces/<workspace-id>/browsers"
$env:PLAYWRIGHT_SERVICE_ACCESS_TOKEN="<token>"
npm start

# Remote with overrides
$env:USE_REMOTE_BROWSER="true"
$env:PLAYWRIGHT_SERVICE_URL="wss://<region>.api.playwright.microsoft.com/playwrightworkspaces/<workspace-id>/browsers"
$env:REMOTE_OS="windows"
$env:REMOTE_BROWSER="firefox"
npm start
```

## Usage (UI)
1) Enter a URL (full `http/https` or just a hostname like `example.com`).  
2) Click **Generate Preview**.  
3) Wait for Playwright to extract metadata, build the preview card, and return the screenshot.  
4) When the image loads, the status bar will show “Preview ready.” with a **Download** link.

## API (POST /api/generate-preview)
Request:
```json
{ "url": "https://example.com" }
```

Response (200):
```json
{
  "metadata": {
    "title": "...",
    "description": "...",
    "image": "...",
    "domain": "example.com"
  },
  "previewImage": "data:image/png;base64,..."
}
```

Example curl:
```bash
curl -X POST http://localhost:3000/api/generate-preview \
  -H "Content-Type: application/json" \
  -d '{"url":"https://example.com"}'
```

## Notes & Troubleshooting
- Timeout: pages must load within ~15s; network-idle wait is best-effort.
- Missing metadata: fallbacks use `document.title`, `meta[name="description"]`, and the hostname.
- Images: if `og:image` is absent or fails to load, the card still renders text-only.
- Browser lifecycle: Chromium is launched per request and closed on completion/error.
