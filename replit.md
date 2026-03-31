# Workspace

## AI Integration
- **OpenAI**: Provisioned via Replit AI Integrations (env vars: `AI_INTEGRATIONS_OPENAI_BASE_URL`, `AI_INTEGRATIONS_OPENAI_API_KEY`)
- Used for: Svify Agent chat on the Interface page (code edits, questions)
- Model: `gpt-5.2` via `@workspace/integrations-openai-ai-server`

## Overview

pnpm workspace monorepo using TypeScript. Contains Svify — a Spotify clone music streaming platform.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: SQLite (better-sqlite3) + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)
- **Frontend**: React + Vite + Tailwind CSS + Zustand + Lucide React

## Structure

```text
artifacts-monorepo/
├── artifacts/
│   ├── api-server/         # Express API server (port from $PORT, dev binds 8080)
│   ├── admin/              # Svify Admin Panel (React + Vite)
│   └── svify/              # Svify React frontend (Spotify clone)
├── lib/                    # Shared libraries
│   ├── api-spec/           # OpenAPI spec + Orval codegen config
│   ├── api-client-react/   # Generated React Query hooks
│   ├── api-zod/            # Generated Zod schemas from OpenAPI
│   └── db/                 # Drizzle ORM schema + DB connection
├── scripts/
│   └── src/seed.ts         # Database seeder (22 artists, 65 songs, 20 albums, 16 playlists)
├── svify.db                # SQLite database (used by API server via SQLITE_PATH env)
└── svify.sql               # Full SQL schema dump (for reference/restore)
```

## Svify — Music Streaming App

### Brand
- Product: **Svify** (Spotify-inspired)
- Primary green: `#1DB954`
- Background: `#121212` (dark)
- Card background: `#282828`
- Text: `#FFFFFF`
- Muted text: `#B3B3B3`

### Pages
- `/` — Home: quick access grid, "Made For You", "Recently Played", "New Releases"
- `/search` — Search with genre browsing
- `/library` — Full library view
- `/playlist/:id` — Playlist detail with song list
- `/artist/:id` — Artist detail

### Features
- Three-column desktop layout (sidebar + main content + right sidebar)
- Floating bottom player bar with play/pause, skip, seek, shuffle, repeat, volume
- Click-to-play songs from any list
- Like/unlike songs
- Library with playlists
- **Local Music**: Upload MP3 files stored in browser IndexedDB, real audio playback via Web Audio API singleton (`audioEngine`), cover image upload, metadata entry (title, artist, album), delete songs

### Local Music Architecture
- `src/lib/localMusicDB.ts` — IndexedDB wrapper (stores metadata + audio blobs in two object stores)
- `src/lib/audioEngine.ts` — Singleton `Audio` element for real MP3 playback; emits timeupdate/ended events
- `src/store/useLocalMusicStore.ts` — Zustand store for local song list; lazy-loads from IndexedDB
- `src/store/usePlayerStore.ts` — Uses `PlayableSong` (superset of `Song`) supporting both API and local songs
- `src/components/UploadMusicModal.tsx` — Upload modal (file picker, cover art, metadata fields)
- `src/components/LocalSongsList.tsx` — Desktop table + mobile card list for local songs
- Library page integrates local music section with upload button (both desktop + mobile)

## Database Schema

- `artists` — id, name, avatarUrl, bio, monthlyListeners
- `albums` — id, title, artistId, coverUrl, releaseDate
- `songs` — id, title, artistId, albumId, duration, audioUrl, coverUrl, liked
- `playlists` — id, name, coverUrl, description, isPublic
- `playlist_songs` — playlistId, songId, position

## API Endpoints

All endpoints prefixed with `/api`:
- `GET /api/home` — Home page data
- `GET /api/artists` — All artists
- `GET /api/artists/:id` — Artist detail with albums + top songs
- `GET /api/albums` — All albums
- `GET /api/albums/:id` — Album with songs
- `GET /api/songs` — All songs (with optional `?search=`)
- `POST /api/songs/:id/like` — Toggle like
- `GET /api/playlists` — All playlists
- `POST /api/playlists` — Create playlist
- `GET /api/playlists/:id` — Playlist with songs
- `GET /api/search?q=` — Search across songs, artists, albums, playlists

## Admin Panel

URL: `/admin/`
Default credentials: `svifyadmin` / `SvifyAdmin123!`
Features: user management (view/edit/suspend/delete/warn), app settings, database export/import, admin log, system restart.

## Database

- Path: `/home/runner/workspace/svify.db` (set via `SQLITE_PATH` env var in api-server's dev script)
- The api-server `package.json` dev script exports `SQLITE_PATH=/home/runner/workspace/svify.db`
- Schema managed by Drizzle ORM (`lib/db/`)
- Run migrations: `pnpm --filter @workspace/db run push`

## Seeding

Run: `SQLITE_PATH=/home/runner/workspace/svify.db pnpm --filter @workspace/scripts run seed`

Seeds 22 artists, 20 albums, 65 songs, 16 playlists, 184 playlist-song associations.
