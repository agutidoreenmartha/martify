# Martify

Martify is a private music player that runs on your own computer. Add your own songs,
make playlists, like songs, read lyrics, and keep a queue. Nothing is sent to the internet.

## What you need

- **Windows** (the start button is a `.bat` file)
- **Java 17 or newer**. If you do not have it, install "Temurin" from https://adoptium.net
- Your own music files. **No songs are included.**

## Start it

1. Double-click **Start Martify.bat**.
2. A black window opens. **Keep it open** while you listen. Closing it stops Martify.
3. After a few seconds your browser opens Martify at http://localhost:8080
4. The first time, choose **Sign up** to make your own account, then open **Upload** to add songs.

## Make it feel like an app

In Microsoft Edge or Google Chrome, open Martify, then open the browser menu and choose
**Apps, then Install this site as an app** (in Chrome: **Cast, save and share, then Install page as app**).
Martify gets its own window and a desktop icon.
The black start window must still be running, so start Martify with the .bat file first.

## Where your data is

Everything you add is saved in the **data** folder next to `martify.jar`:

- `data/martify.mv.db` holds accounts, playlists, likes and your listening history
- `data/uploads` holds your songs and cover pictures
- `data/jwt-secret.txt` is the private key that keeps logins safe. Do not share it.

**To back up Martify, close it and copy the data folder.**
**Before you give Martify to someone, do not include the data folder.**

## Settings

Open `application.properties` with Notepad. You can change the port (if 8080 is already used),
allow other devices on your network to open Martify, or use a PostgreSQL database.
The comments in the file explain each setting.

## Problems

- **The browser says the site cannot be reached.** Wait a few more seconds and refresh.
  If the black window shows a red error, read the first line of it.
- **Port 8080 is already in use.** Close the other program, or change `server.port` in
  `application.properties` (and open the new address).
- **"Java is not installed".** Install Java 17 or newer from https://adoptium.net.
- **You forgot your password.** There is no reset yet. Make a new account, or delete the
  `data` folder to start again from nothing (this deletes everything).

## About the music

Only upload music you own or have permission to use. Do not put other people's songs or lyrics
in a copy of Martify that you share.

## For developers

- Backend: Java 17, Spring Boot, JPA. Frontend: React with Vite.
- While developing, the backend runs on port 8080 (with PostgreSQL) and the frontend on port 3000
  (`npm run dev -- --port 3000`). See `application.properties.example` in the backend project.
- `build-martify.ps1` builds the website, copies it into the backend, packages one `martify.jar`,
  and prepares this folder.
