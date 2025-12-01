const express = require('express');
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const app = express();
const PORT = process.env.PORT || 3000;
const PLAYWRIGHT_SERVICE_URL = process.env.PLAYWRIGHT_SERVICE_URL;
const PLAYWRIGHT_SERVICE_ACCESS_TOKEN = process.env.PLAYWRIGHT_SERVICE_ACCESS_TOKEN;
const USE_REMOTE_BROWSER = String(process.env.USE_REMOTE_BROWSER || '').toLowerCase() === 'true';
// Defaults for remote params with env overrides
const REMOTE_OS = (process.env.REMOTE_OS || 'linux').toLowerCase(); // linux|windows|mac
const REMOTE_BROWSER = (process.env.REMOTE_BROWSER || 'chromium').toLowerCase(); // chromium|firefox|webkit

app.set('port', PORT);
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const normalizeHttpUrl = (value) => {
  if (!value) return null;
  const tryParse = (candidate) => {
    try {
      const parsed = new URL(candidate);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.toString() : null;
    } catch {
      return null;
    }
  };

  return tryParse(value) || tryParse(`https://${value}`);
};

const escapeHtml = (value = '') =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const previewTemplate = fs.readFileSync(
  path.join(__dirname, 'templates', 'preview-card.html'),
  'utf8'
);

const renderPreviewTemplate = ({ title, description, image, domain }) => {
  const safeTitle = escapeHtml(title || 'Untitled page');
  const safeDescription = escapeHtml(description || 'No description available yet.');
  const safeDomain = escapeHtml(domain || 'unknown site');
  const imageSection =
    image && typeof image === 'string'
      ? `<div class="card-image"><img src="${escapeHtml(image)}" alt="Preview image" onerror="this.style.display='none'"></div>`
      : '';

  return previewTemplate
    .replace('{{IMAGE_SECTION}}', imageSection)
    .replace('{{TITLE}}', safeTitle)
    .replace('{{DESCRIPTION}}', safeDescription)
    .replace('{{DOMAIN}}', safeDomain);
};

app.get('/preview-card', (req, res) => {
  const { title = '', description = '', image = '', domain = '' } = req.query;
  const html = renderPreviewTemplate({ title, description, image, domain });
  res.send(html);
});

app.post('/api/generate-preview', async (req, res) => {
  const { url } = req.body || {};

  const normalizedUrl = normalizeHttpUrl(url);
  if (!normalizedUrl) {
    return res.status(400).json({ error: 'Please enter a valid URL.' });
  }

  const targetUrl = new URL(normalizedUrl);
  let browser;

  try {
    if (USE_REMOTE_BROWSER) {
      if (!PLAYWRIGHT_SERVICE_URL) {
        throw new Error('USE_REMOTE_BROWSER is true but PLAYWRIGHT_SERVICE_URL is not set.');
      }
      // Append required query params (os & browser)
      let wsUrl = PLAYWRIGHT_SERVICE_URL;
      try {
        const u = new URL(wsUrl);
        const os = ['linux','windows','mac'].includes(REMOTE_OS) ? REMOTE_OS : 'linux';
        const br = ['chromium','firefox','webkit'].includes(REMOTE_BROWSER) ? REMOTE_BROWSER : 'chromium';
        u.searchParams.set('os', os);
        u.searchParams.set('browser', br);
        wsUrl = u.toString();
      } catch {
        // If URL parsing fails, proceed with original value
      }
      const connectOptions = PLAYWRIGHT_SERVICE_ACCESS_TOKEN
        ? { headers: { Authorization: `Bearer ${PLAYWRIGHT_SERVICE_ACCESS_TOKEN}` } }
        : undefined;
      browser = await chromium.connect(wsUrl, connectOptions);
    } else {
      browser = await chromium.launch({ headless: true });
    }
    const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });

    await page.goto(normalizedUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
    try {
      await page.waitForLoadState('networkidle', { timeout: 5000 });
    } catch {
      // If network stays busy, continue with what we have.
    }

    const rawMetadata = await page.evaluate(() => {
      const pick = (selector) => document.querySelector(selector)?.content?.trim() || '';
      const fallbackDescription = document.querySelector('meta[name="description"]')?.content?.trim() || '';
      return {
        title: pick('meta[property="og:title"]'),
        description: pick('meta[property="og:description"]') || fallbackDescription,
        image: pick('meta[property="og:image"]'),
        domain: pick('meta[property="og:site_name"]') || window.location.hostname,
        pageTitle: document.title || ''
      };
    });

    const metadata = {
      title: rawMetadata.title || rawMetadata.pageTitle || targetUrl.hostname,
      description: rawMetadata.description || '',
      image: rawMetadata.image || null,
      domain: rawMetadata.domain || targetUrl.hostname
    };

    const previewHtml = renderPreviewTemplate({
      title: metadata.title,
      description: metadata.description,
      image: metadata.image,
      domain: metadata.domain
    });
    await page.setContent(previewHtml, { waitUntil: 'load' });
    const cardHandle = await page.$('[data-preview-card]');
    if (!cardHandle) {
      throw new Error('Preview card failed to render.');
    }
    const screenshotBuffer = await cardHandle.screenshot({ type: 'png' });

    res.json({
      metadata,
      previewImage: `data:image/png;base64,${screenshotBuffer.toString('base64')}`
    });
  } catch (error) {
    console.error('Preview generation failed', error);
    res.status(500).json({ error: 'Preview generation failed.' });
  } finally {
    if (browser) {
      await browser.close();
    }
  }
});

app.listen(PORT, () => {
  console.log(`Social Preview Generator running at http://localhost:${PORT}`);
});
