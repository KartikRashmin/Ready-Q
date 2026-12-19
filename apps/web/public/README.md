# readyQ Brand Assets

Please store your brand asset images inside this folder:

1. **`logo.png`** (Long logo: "Ready" text with the Q icon just next to it):
   - **Path:** `apps/web/public/logo.png`

2. **`brand-icon.svg`** (Q brand icon — source for the favicon, header logo, and auth pages;
   edit this file, then regenerate `icon.png` with `rsvg-convert -w 1200 -h 1200`):
   - **Path:** `apps/web/public/brand-icon.svg`

3. **`icon.png`** (Square PNG favicon / apple-touch-icon, generated from `brand-icon.svg`):
   - **Path:** `apps/web/public/icon.png`

Vite serves any file placed in this `public` folder from the root URL `/` (i.e. `/logo.png` and `/icon.png`).
