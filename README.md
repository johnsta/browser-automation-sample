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

### Local Browser Mode
```bash
npm install
npx playwright install chromium
```

### Azure Playwright Remote Browser Mode
```bash
npm install
# Note: npm init requires playwright.config.ts to exist (minimal config is sufficient)
npm init @azure/playwright@latest
az login
```

This installs dependencies and configures Azure Playwright service integration.

## Run

### Local Browser (Default)
```bash
npm start
# then open http://localhost:3000
```

### Remote Browser (Azure Playwright) - Entra ID Auth
```powershell
$env:USE_REMOTE_BROWSER="true"
$env:PLAYWRIGHT_SERVICE_URL="wss://<region>.api.playwright.microsoft.com/playwrightworkspaces/<workspace-id>/browsers"
npm start
```

### Remote Browser (Azure Playwright) - Access Token Auth
```powershell
$env:USE_REMOTE_BROWSER="true"
$env:PLAYWRIGHT_SERVICE_URL="wss://<region>.api.playwright.microsoft.com/playwrightworkspaces/<workspace-id>/browsers"
$env:PLAYWRIGHT_SERVICE_ACCESS_TOKEN="<your-access-token>"
npm start
```

## Remote vs Local Browser

By default, the server launches a local Playwright Chromium browser. To connect to Azure Playwright service, set `USE_REMOTE_BROWSER=true`.

### Environment Variables

**Local mode:**
- No environment variables needed

**Remote mode (Azure Playwright):**
- `USE_REMOTE_BROWSER` – Set to `true` to enable remote browser
- `PLAYWRIGHT_SERVICE_URL` – Azure Playwright WebSocket endpoint (format: `wss://<region>.api.playwright.microsoft.com/playwrightworkspaces/<workspace-id>/browsers`)

**Authentication (choose one):**
- **Entra ID (default):** Azure authentication via `az login` (uses `DefaultAzureCredential`)
- **Access Token:** Set `PLAYWRIGHT_SERVICE_ACCESS_TOKEN` environment variable with your service access token

### How it works

When `USE_REMOTE_BROWSER=true`:
1. Server calls `getConnectOptions()` from `@azure/playwright`
2. Authenticates using either:
   - `DefaultAzureCredential` (Entra ID) if no access token is set
   - Access token authentication if `PLAYWRIGHT_SERVICE_ACCESS_TOKEN` is provided
3. Automatically constructs WebSocket endpoint and auth headers
4. Connects to cloud-hosted browser via `chromium.connect()`

Configuration is read from `playwright.service.config.ts` which sets:
- OS: Linux (default)
- Browser: Chromium
- Network: localhost access enabled via `<loopback>`
- Timeout: 3 minutes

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
