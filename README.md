# Instagram Reels Downloader

> Paste a Reel URL → preview → download MP4.

## ⚠️ Important Notes
- This tool is intended **only for personal use** with publicly available Reels. Downloading or redistributing content may violate **Instagram Terms of Use** and **copyright**. Obtain permission from content owners.
- Some Reels require login or are region-restricted. In those cases the HTML scraper may fail. You can set `USE_PLAYWRIGHT=true` in `.env` to enable a headless browser fallback (install size increases).

## Quick Start
```bash
cp .env.example .env
npm i
npm run dev
# open http://localhost:8080
```

## Deploying
- **VPS / Docker**: Works out of the box.
- **Serverless (Vercel/Netlify)**: Not recommended for Playwright fallback or streaming large videos.

## Customize
- Edit `public/styles.css` for branding/theme.
- Update `ALLOWED_ORIGINS` in `.env` if you’ll use a separate frontend domain.
- The `/api/proxy` endpoint forces a download filename that starts with `APP_NAME`.
