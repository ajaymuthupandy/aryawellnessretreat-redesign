# Arya Wellness Retreat: redesign

Static site for Arya Wellness Retreat, a female-only wellness hostel in Ubud, Bali. Deployed on Vercel.

## Structure

| Path | What it is |
|---|---|
| `index.html`, `hotel/`, `rooms/`, `contact/`, `careers/`, `terms-conditions/` | Built pages (deployed) |
| `assets/` | CSS, JS, WOFF2 fonts, WebP images (deployed) |
| `api/contact.js` | Vercel function that emails the Contact and Careers forms (deployed) |
| `_src/` | Page sources, layout, partials, original JPG/TTF masters (not deployed) |
| `build.py`, `optimize_assets.py` | Build tools (not deployed) |
| `audit/` | UI/UX audit report (not deployed) |

`.vercelignore` keeps everything marked "not deployed" out of Vercel, so the deployment holds only the optimised site (about 3.3 MB).

## Editing

1. Edit pages in `_src/pages/`, the shared header/footer in `_src/layout.html`, styles in `assets/css/site.css`.
2. Refer to photos as `/assets/img/<name>.jpg`; the build swaps in the WebP sizes with `srcset`.
3. New or replaced photos go in `_src/img/`.
4. Rebuild, then commit the generated files:

```bash
python optimize_assets.py   # only when photos or fonts change (needs Pillow; fonts also need fonttools + brotli)
python build.py
```

## Images

Each photo is published as WebP at 480px and 960px wide, plus 1600px for full-width hero photos only. Browsers pick the size they need. Images are cached for 30 days and fonts for a year (see `vercel.json`).

## Forms

The forms post to `/api/contact`, which sends email through [Resend](https://resend.com). Set these in Vercel → Project → Settings → Environment Variables:

- `RESEND_API_KEY`
- `CONTACT_FROM`, e.g. `Arya Website <website@aryawellnessretreat.com>` (domain verified in Resend)

Until they are set, the forms fall back to opening the visitor's email app.
