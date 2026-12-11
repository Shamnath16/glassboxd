# Glassboxd

An **AMOLED Dark (`#000000`) + iOS 27 Liquid Glass** companion PWA for Letterboxd — ready to deploy publicly on **Vercel** (free HTTPS + Python serverless APIs) or **Render**, and installable on iPhone via **Add to Home Screen**.

## Features
- **True AMOLED Dark + iOS 27 Liquid Glass UI**: Pure `#000000` OLED canvas, optical Fresnel specular borders, pointer-tracking glare, detached floating capsule tab bar with a morphing glass lens, detached Search orb, Dynamic Island toast pill, and swipe-to-dismiss sheets.
- **Where to Watch (Streaming Services)**: Region-aware Stream / Rent / Buy availability, "My Services" subscription selector, and one-tap **Streamable Now** Watchlist filtering.
- **Custom Poster & Backdrop Studio**: Swap any film's poster or backdrop using built-in editorial art editions, image URLs, device image uploads (stored persistently in IndexedDB), or live TMDB alternate poster galleries.
- **Letterboxd Account Sync**:
  - **Live Public RSS Sync**: Enter your Letterboxd username to pull your latest diary entries, half-star ratings, likes, reviews, and posters via `/api/letterboxd-rss`.
  - **Official ZIP / CSV Export Import**: Drop your `letterboxd-*.zip` export (or individual `.csv` files) from `letterboxd.com/settings/data/` — decompressed privately in your browser (with `/api/import-zip` fallback).
  - **One-Tap Letterboxd Handoff**: Deep-links directly to each film on Letterboxd.
- **Cinema Stats Dashboard**: Local analytics including total hours watched, average rating, 0.5★–5.0★ rating distribution histogram, decades breakdown, top genres, and watchlist streamability.

## Deploy Publicly (Recommended: Vercel — Free HTTPS)
1. Push this folder to a GitHub repository.
2. Go to [vercel.com/new](https://vercel.com/new), import the repo, and click **Deploy** (zero config needed — `vercel.json` + `/api/*.py` Python serverless functions + `public/` are preconfigured).
3. Open your live `https://<your-app>.vercel.app` link on your iPhone in Safari and tap **Share → Add to Home Screen**.

### Alternative: Render (Free Web Service)
Import the GitHub repo at [dashboard.render.com](https://dashboard.render.com) — `render.yaml` starts `python server.py` automatically on `$PORT`.

### Local Dev
```powershell
python server.py
```
Open `http://localhost:8765`.
