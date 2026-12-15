# Game Company Sim — MongoDB cloud accounts

The **game frontend** remains on GitHub Pages (and can also run as a static site
on Vercel). Vercel automatically deploys the Node.js Functions under `api/`
from the same `game-company-sim` GitHub repository. MongoDB is **never
accessed from the browser**.

## Vercel setup (required before login works)

1. In MongoDB Atlas, **rotate any password previously shared in screenshots or
   chat**. Create a dedicated app database user with `readWrite` permission on
   `game_company_sim` only. Do not create an admin user for the game.
2. In Atlas Network Access, allow the trusted backend's outbound IP addresses.
   Free Vercel functions may not have fixed egress IPs; `0.0.0.0/0` is a
   high-risk temporary testing workaround and must be accompanied by least
   privilege credentials, TLS and ideally replaced by network restrictions.
3. In Vercel project **Settings > Environment Variables** add:
   - `MONGODB_URI` — **secret**, rotated Atlas `mongodb+srv://...` connection URI.
   - `MONGODB_DB` — `game_company_sim` (optional; defaults to this).
   - `GCS_ALLOWED_ORIGINS` — optional comma-separated list of exact additional
      **HTTPS origins** for preview or custom domains.
4. Verify Vercel is linked to the original `game-company-sim` repository and
   that its **Root Directory** is the repository root.
5. **Redeploy after setting environment variables**.
6. Visit `https://gachasim.vercel.app/api/health` — it should
   return `{"ok":true,"database":"ready"}` after the connection is configured.

**Never commit the connection URI** to the repository, GitHub Pages, build
environment variables prefixed `PUBLIC_`/`VITE_`, or screenshots.

## Design

- **Guest** — uses existing local IndexedDB snapshots, migrations and recovery
  (with existing localStorage fallback when IndexedDB is unavailable).
- **Account** — creates a session in MongoDB and saves snapshots via Vercel
  `/api/save`; it does **not** also write cloud progress into guest IndexedDB.
- **Switching** — upon login, the player can open the account's existing save,
  start fresh, or explicitly upload the guest company. Uploading over an existing
  cloud save needs confirmation; the server stores `previousSnapshot`.
- **Multi-device** — every upload supplies the last seen revision, and the server
  rejects conflicting writes with HTTP 409. Players must reload before saving.
- **Offline** — guest continues normally; cloud mode pauses the clock if a save
  cannot be confirmed. It never silently falls back to overwriting guest data.
- **Session** — a randomly generated bearer token is stored in per-tab
  `sessionStorage`, never in the game snapshot. Closing the tab may require
  signing in again. Tokens are hashed in MongoDB and expire in 7 days.
- **Size** — cloud snapshots currently have a 3 MiB limit. Large saves can be
  exported locally and should be compressed before any production expansion.

## API

| Endpoint | Method | Use |
|---|---|---|
| `/api/health` | GET | MongoDB connectivity |
| `/api/register` | POST | Create account |
| `/api/login` | POST | Authenticate |
| `/api/session` | GET | Verify bearer token |
| `/api/logout` | POST | Revoke bearer token |
| `/api/save` | GET | Read authenticated cloud snapshot |
| `/api/save` | PUT | Save with revision / conflict prevention |

The game uses `https://gachasim.vercel.app` as the canonical API origin.
Do **not** call `https://game-company-sim-vercel.vercel.app` from the
browser: Vercel redirects that domain (HTTP 307) and preflighted login and
cloud-save requests will fail. When the project domain changes, update
`CLOUD_API` in `src/cloud-save.js` and the allowed origins together.

Only exact configured CORS origins can call the browser API. Passwords use
salted, memory-hard scrypt hashes; database and session credentials are
server-only.

## Production hardening before allowing public registrations

This is the initial registration/login implementation, not a complete identity
provider. Add **email ownership verification**, password reset/recovery,
abuse monitoring, breached-password checks, account deletion, storage quota
monitoring and backups, and stronger per-IP rate limiting before public release.

Because Vercel Hobby has usage and noncommercial restrictions, check eligibility
before distributing or monetizing the service.
