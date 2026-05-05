const axios = require('axios');
const puppeteer = require('puppeteer');
const { USER_AGENTS } = require('./config');

async function fetchHTML(url) {
  let lastErr;

  // Try fast Axios fetch first
  for (const ua of USER_AGENTS) {
    try {
      const { data } = await axios.get(url, {
        timeout: 15000,
        headers: {
          'User-Agent': ua,
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
          'Accept-Encoding': 'gzip, deflate, br',
          'Cache-Control': 'no-cache',
          'Pragma': 'no-cache',
          'Sec-Fetch-Dest': 'document',
          'Sec-Fetch-Mode': 'navigate',
          'Sec-Fetch-Site': 'none',
          'Sec-Fetch-User': '?1',
          'Upgrade-Insecure-Requests': '1',
        },
        maxRedirects: 5,
        validateStatus: (s) => s < 400,
      });
      return { html: data, method: 'axios' };
    } catch (e) {
      lastErr = e;
      if (e.response && e.response.status !== 403 && e.response.status !== 429) {
        throw e;
      }
    }
  }

  // Fallback to Puppeteer
  console.log(`[Puppeteer Fallback] ${url} blocked basic requests. Trying headless browser...`);
  let browser;
  try {
    browser = await puppeteer.launch({
      headless: 'new',
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-blink-features=AutomationControlled']
    });
    const page = await browser.newPage();

    await page.setUserAgent(USER_AGENTS[0]);
    await page.setViewport({ width: 1366, height: 768 });

    await page.setRequestInterception(true);
    page.on('request', (req) => {
      const type = req.resourceType();
      if (['image', 'stylesheet', 'font', 'media'].includes(type)) {
        req.abort();
      } else {
        req.continue();
      }
    });

    const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 });

    if (!response.ok() && response.status() !== 304) {
      throw { response: { status: response.status(), statusText: response.statusText() } };
    }

    const screenshot = await page.screenshot({ encoding: 'base64', type: 'jpeg', quality: 60 });
    const html = await page.content();
    await browser.close();
    return { html, method: 'puppeteer', screenshot: `data:image/jpeg;base64,${screenshot}` };
  } catch (err) {
    if (browser) await browser.close();
    throw lastErr || err;
  }
}

async function checkUrlExists(url) {
  const headers = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'Accept': '*/*'
  };
  try {
    const res = await axios.head(url, { timeout: 3000, headers });
    return res.status >= 200 && res.status < 400;
  } catch {
    try {
      const res = await axios.get(url, { timeout: 3000, headers });
      return res.status >= 200 && res.status < 400;
    } catch {
      return false;
    }
  }
}

async function checkLinkStatus(url) {
  const headers = { 'User-Agent': USER_AGENTS[0], 'Accept': '*/*' };
  const started = Date.now();
  try {
    const response = await axios.head(url, {
      timeout: 7000, headers, maxRedirects: 5, validateStatus: () => true
    });
    return {
      url, status: response.status,
      ok: response.status >= 200 && response.status < 400,
      responseTime: Date.now() - started,
      finalUrl: response.request?.res?.responseUrl || url
    };
  } catch (_headErr) {
    try {
      const response = await axios.get(url, {
        timeout: 7000, headers, maxRedirects: 5, validateStatus: () => true
      });
      return {
        url, status: response.status,
        ok: response.status >= 200 && response.status < 400,
        responseTime: Date.now() - started,
        finalUrl: response.request?.res?.responseUrl || url
      };
    } catch (err) {
      return {
        url, status: null, ok: false,
        responseTime: Date.now() - started,
        error: err.code || err.message || 'Request failed'
      };
    }
  }
}

async function fetchTextFile(url) {
  const started = Date.now();
  try {
    const response = await axios.get(url, {
      timeout: 12000,
      headers: { 'User-Agent': USER_AGENTS[0], 'Accept': 'text/plain,application/xml,text/xml,*/*' },
      maxRedirects: 5, responseType: 'text',
      transformResponse: [(data) => data],
      validateStatus: () => true
    });
    return {
      url, status: response.status,
      ok: response.status >= 200 && response.status < 400,
      contentType: response.headers['content-type'] || '',
      bytes: Buffer.byteLength(String(response.data || ''), 'utf8'),
      responseTime: Date.now() - started,
      body: String(response.data || '')
    };
  } catch (err) {
    return {
      url, status: null, ok: false, contentType: '', bytes: 0,
      responseTime: Date.now() - started, body: '',
      error: err.code || err.message || 'Fetch failed'
    };
  }
}

module.exports = { fetchHTML, checkUrlExists, checkLinkStatus, fetchTextFile };
