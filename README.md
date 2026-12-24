# Martify

[![CI](https://github.com/agutidoreenmartha/martify/actions/workflows/ci.yml/badge.svg)](https://github.com/agutidoreenmartha/martify/actions/workflows/ci.yml)

A private, full-stack music player. Upload your own songs, build playlists, follow synced lyrics, and keep
everything on your own device. It comes in two editions that share the same screens.

**[Try the phone edition](https://martify-app-phone-easy-to-use-version.netlify.app)**
(works in the browser, installs as an app on Android, and works offline. It starts empty, so add a few of
your own songs from the Upload page.)

## Two editions, one interface

| | Desktop edition | Phone edition |
| --- | --- | --- |
| Where the data lives | A database and an `uploads` folder on your computer | Inside the browser (IndexedDB) |
| Needs a server | Yes: Spring Boot, packaged as one `martify.jar` | No |
| Login | Yes (BCrypt passwords and JWT tokens) | No (one local user) |
| Works offline | On your own computer | Yes, installable PWA |

## Features

- Upload one song or many at once, with cover pictures and lyrics
- Playlists with their own covers (or an automatic collage), liked songs, search and sorting
- Player with shuffle, repeat, queue, sleep timer, playback speed, keyboard shortcuts and media keys
- Plain and time-synced lyrics (`[mm:ss.xx]` lines) that scroll and highlight while the song plays
- Recently played and most played, built from real listening history
- Account settings, light and dark themes, and a layout that fits phones

## How it fits together

```mermaid
flowchart LR
  subgraph desktop["Desktop edition"]
    A["React app in the browser"] -- "REST /api with a JWT" --> B["Spring Boot API"]
    B --> C[("PostgreSQL or H2")]
    B --> D[("uploads folder")]
  end
  subgraph phone["Phone edition"]
    E["The same React app"] --> F["localApi.js"]
    F --> G[("IndexedDB")]
  end
```

The React screens only ever call one function, `request("/songs")`, `request("/playlists")` and so on.
In the desktop edition that sends an HTTP request to the Spring Boot API. In the phone edition,
`localApi.js` answers the same request from the phone's own storage, so the screens did not need to change.

## Tech

- **Backend:** Java 17, Spring Boot 3, Spring Data JPA (Hibernate), PostgreSQL (development) and H2 (desktop app),
  JWT with jjwt, BCrypt, multipart file uploads with HTTP range support (so seeking in a song works)
- **Frontend:** React and Vite, plain CSS with theme variables, the Media Session API, IndexedDB,
  a service worker for offline use
- **Tooling:** Maven wrapper, a PowerShell build script, Node's built-in test runner, GitHub Actions

## Design decisions worth knowing

- **Ownership checks on the server.** Users can only change their own playlists, likes and songs. The server
  takes the user from the token, never from the request.
- **Safe file handling.** Uploads get random file names, a type allow-list (no SVG, which can carry scripts),
  and size limits. Deleting a song also deletes its files and every playlist, like and history entry that pointed to it.
- **No secrets in the code.** Database passwords and the token secret come from settings files that are not in
  this repository. The desktop app creates its own random secret the first time it runs.
- **Tested logic.** The phone edition's built-in API has automated tests (`npm test` in `spotify-frontend`).

## Run it for development

You need Java 17 or newer, Node.js (LTS) and PostgreSQL.

1. Create a PostgreSQL database called `spotify_clone`.
2. Copy `spotify-backend/src/main/resources/application.properties.example` to `application.properties` in the same
   folder and fill in your own password and a long random secret.
3. Start the backend (`./mvnw spring-boot:run` inside `spotify-backend`). It listens on port 8080.
4. In `spotify-frontend`: `npm install`, then `npm run dev -- --port 3000`, and open http://localhost:3000

Try the phone edition on your computer with `npm run dev:phone` (http://localhost:3001). Run the tests with `npm test`.

## Build the editions

- **Desktop app:** put `build-martify.ps1` and `martify-files` next to the two project folders and run
  `.\build-martify.ps1` in PowerShell. You get a `Martify` folder with `Start Martify.bat`. It needs Java 17+.
- **Phone edition:** `npm run build:phone` in `spotify-frontend`, then upload the `dist-phone` folder to any https
  static host (this project uses Netlify).

## How this was built

Martify is a learning project that started with the idea of making a spotify clone for playing local music. I designed the features, wrote and debugged much of the code myself, including several controllers and screens, with guidance from an AI assistant (Claude) for architecture, code review and explanations. I ran and tested every part.

## Music and copyright

No music is included. Only add music you own or have permission to use.

## License

MIT, see [LICENSE](LICENSE).
