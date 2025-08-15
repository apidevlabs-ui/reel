import express from 'express';
import dotenv from 'dotenv';
import helmet from 'helmet';
import morgan from 'morgan';
import path from 'path';
import { fileURLToPath } from 'url';
import { validateReelUrl, parseOriginList, sendJson } from './src/utils.js';
import { getReelDirectUrl } from './src/scraper.js';
import { buildRateLimiter } from './src/rateLimit.js';
import axios from 'axios';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 8080;
const allowedOrigins = parseOriginList(process.env.ALLOWED_ORIGINS || 'http://localhost:' + PORT);

// Security
app.use(helmet({
  contentSecurityPolicy: false, // simple for demo; harden for production
  crossOriginResourcePolicy: { policy: 'cross-origin' }
}));
app.disable('x-powered-by');

// Logging
app.use(morgan('tiny'));

// Static site
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json({ limit: '200kb' }));

// Simple CORS allowlist
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (!origin || allowedOrigins.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin || '*');
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

// Rate limit (IP + endpoint)
const limiter = buildRateLimiter({ points: 20, duration: 60 }); // 20 requests/min per IP

app.post('/api/download', async (req, res) => {
  try {
    await limiter.consume(req.ip);
  } catch (e) {
    return sendJson(res, 429, { success: false, error: 'Too many requests. Please slow down.' });
  }

  const { reelUrl } = req.body || {};
  if (!validateReelUrl(reelUrl)) {
    return sendJson(res, 400, { success: false, error: 'Invalid Instagram Reel URL.' });
  }

  try {
    const meta = await getReelDirectUrl(reelUrl);
    if (!meta || !meta.videoUrl) {
      return sendJson(res, 404, { success: false, error: 'Unable to extract video. It may be private or require login.' });
    }

    // Provide a proxy link so users can download even if Instagram blocks direct hotlinking.
    const proxy = `/api/proxy?src=${encodeURIComponent(meta.videoUrl)}&name=${encodeURIComponent(meta.title || 'reel')}`;

    return sendJson(res, 200, {
      success: true,
      downloadLink: proxy,
      directSource: meta.videoUrl, // for debugging / advanced users
      title: meta.title || 'Instagram Reel',
      thumbnail: meta.thumbnail || null
    });
  } catch (err) {
    console.error(err);
    return sendJson(res, 500, { success: false, error: 'Server error while fetching the video.' });
  }
});

// Stream/proxy the MP4 so browsers treat it as a file from our origin.
app.get('/api/proxy', async (req, res) => {
  const src = req.query.src;
  const name = req.query.name || 'reel';
  if (!src || !/^https?:\/\//i.test(src)) {
    return sendJson(res, 400, { success: false, error: 'Bad source URL.' });
  }

  // Set content-disposition to force download in most browsers
  const fileName = `${process.env.APP_NAME || 'ReelsDownloader'}-${Date.now()}-${name}.mp4`.replace(/[^\w.-]+/g, '_');
  res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);

  try {
    const response = await axios({
      method: 'GET',
      url: src,
      responseType: 'stream',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36',
        'Referer': 'https://www.instagram.com/'
      },
      maxRedirects: 5,
      timeout: 20000
    });

    res.setHeader('Content-Type', response.headers['content-type'] || 'video/mp4');
    response.data.pipe(res);
  } catch (e) {
    console.error('Proxy error:', e.message);
    if (!res.headersSent) return res.status(502).json({ success: false, error: 'Failed to proxy video stream.' });
    try { res.end(); } catch {}
  }
});

// Start server
app.listen(PORT, () => {
  console.log(`\n▶ Instagram Reels Downloader running on http://localhost:${PORT}`);
});
