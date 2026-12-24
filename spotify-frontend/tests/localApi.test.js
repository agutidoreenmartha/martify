// Tests for the phone edition's built-in "server" (src/localApi.js).
// Run them with:  npm test
// They use a simple in-memory stand-in for the browser's IndexedDB.

import { test } from "node:test";
import assert from "node:assert/strict";
import { createLocalApi } from "../src/localApi.js";

function memoryStorage() {
  const stores = { songs: new Map(), playlists: new Map(), likes: new Map(), plays: new Map() };
  const keyPaths = { songs: "id", playlists: "id", likes: "songId", plays: "id" };
  let next = 1;
  const copy = (record) => (record ? { ...record } : record);
  return {
    getAll: async (store) => [...stores[store].values()].map(copy),
    get: async (store, key) => copy(stores[store].get(key)),
    add: async (store, record) => {
      const id = next++;
      stores[store].set(id, { ...record, id });
      return id;
    },
    put: async (store, record) => {
      stores[store].set(record[keyPaths[store]], { ...record });
    },
    remove: async (store, key) => {
      stores[store].delete(key);
    },
    clear: async () => {
      for (const map of Object.values(stores)) map.clear();
    },
  };
}

function songForm({ title, artist, seconds = 120, filename = "song.mp3", lyrics, cover }) {
  const form = new FormData();
  form.append("title", title);
  form.append("artistName", artist);
  form.append("durationSeconds", String(seconds));
  if (lyrics) form.append("lyrics", lyrics);
  if (cover) form.append("cover", cover);
  form.append("file", new File([new Uint8Array(100)], filename, { type: "audio/mpeg" }));
  return form;
}

const picture = (name = "cover.png", size = 10) => new File([new Uint8Array(size)], name);

async function addSong(api, details) {
  const res = await api.request("/songs/upload", { method: "POST", body: songForm(details) });
  assert.equal(res.status, 201);
  return res.data;
}

test("uploading a song returns it with a playable link and the owner id", async () => {
  const { request } = createLocalApi(memoryStorage());
  const res = await request("/songs/upload", {
    method: "POST",
    body: songForm({ title: "One", artist: "Artist A", lyrics: "[00:01.00] hello" }),
  });
  assert.equal(res.status, 201);
  assert.equal(res.data.title, "One");
  assert.equal(res.data.artist.name, "Artist A");
  assert.equal(res.data.lyrics, "[00:01.00] hello");
  assert.equal(res.data.uploadedById, 1);
  assert.ok(res.data.audioUrl.startsWith("blob:"));
});

test("bad uploads are rejected with 400", async () => {
  const { request } = createLocalApi(memoryStorage());
  const bad = [
    songForm({ title: "", artist: "x" }),
    songForm({ title: "No artist", artist: "" }),
    songForm({ title: "Wrong type", artist: "x", filename: "notes.txt" }),
    songForm({ title: "Zero length", artist: "x", seconds: 0 }),
    songForm({ title: "Huge cover", artist: "x", cover: picture("big.png", 6 * 1024 * 1024) }),
    songForm({ title: "SVG cover", artist: "x", cover: picture("logo.svg") }),
  ];
  for (const body of bad) {
    const res = await request("/songs/upload", { method: "POST", body });
    assert.equal(res.status, 400);
  }
});

test("listing and searching songs by title or artist", async () => {
  const api = createLocalApi(memoryStorage());
  await addSong(api, { title: "Sunrise", artist: "Ada" });
  await addSong(api, { title: "Moonlight", artist: "Bola" });

  assert.equal((await api.request("/songs")).data.length, 2);
  assert.equal((await api.request("/songs?search=sun")).data[0].title, "Sunrise");
  assert.equal((await api.request("/songs?search=bol")).data[0].title, "Moonlight");
  assert.equal((await api.request("/songs?search=zzz")).data.length, 0);
});

test("editing a song, and rejecting a blank title", async () => {
  const api = createLocalApi(memoryStorage());
  const song = await addSong(api, { title: "Old", artist: "Ada", lyrics: "words" });

  const edited = await api.request(`/songs/${song.id}`, {
    method: "PUT",
    body: { title: "New", artistName: "Ada", lyrics: "" },
  });
  assert.equal(edited.data.title, "New");
  assert.equal(edited.data.lyrics, null);

  const blank = await api.request(`/songs/${song.id}`, {
    method: "PUT",
    body: { title: "  ", artistName: "Ada", lyrics: "" },
  });
  assert.equal(blank.status, 400);
});

test("a song cover can be set, replaced and removed", async () => {
  const api = createLocalApi(memoryStorage());
  const song = await addSong(api, { title: "Covered", artist: "Ada" });

  const first = new FormData();
  first.append("cover", picture("a.jpg"));
  const set = await api.request(`/songs/${song.id}/cover`, { method: "POST", body: first });
  assert.ok(set.data.coverUrl);

  const second = new FormData();
  second.append("cover", picture("b.webp"));
  const replaced = await api.request(`/songs/${song.id}/cover`, { method: "POST", body: second });
  assert.notEqual(replaced.data.coverUrl, set.data.coverUrl);

  const removed = await api.request(`/songs/${song.id}/cover`, { method: "DELETE" });
  assert.equal(removed.data.coverUrl, null);
});

test("playlists keep songs in order without duplicates", async () => {
  const api = createLocalApi(memoryStorage());
  const a = await addSong(api, { title: "A", artist: "x" });
  const b = await addSong(api, { title: "B", artist: "x" });

  const playlist = await api.request("/playlists", { method: "POST", body: { name: "Mix" } });
  assert.equal(playlist.status, 201);
  const id = playlist.data.id;

  await api.request(`/playlists/${id}/songs/${a.id}`, { method: "POST" });
  await api.request(`/playlists/${id}/songs/${a.id}`, { method: "POST" }); // again: no duplicate
  await api.request(`/playlists/${id}/songs/${b.id}`, { method: "POST" });

  const songs = (await api.request(`/playlists/${id}/songs`)).data;
  assert.deepEqual(songs.map((s) => s.title), ["A", "B"]);

  await api.request(`/playlists/${id}/songs/${a.id}`, { method: "DELETE" });
  assert.equal((await api.request(`/playlists/${id}/songs`)).data.length, 1);

  assert.equal((await api.request("/playlists/999/songs/1", { method: "POST" })).status, 404);
  assert.equal((await api.request("/playlists", { method: "POST", body: { name: " " } })).status, 400);
});

test("likes: like twice counts once, unlike removes it", async () => {
  const api = createLocalApi(memoryStorage());
  const song = await addSong(api, { title: "Liked", artist: "x" });

  await api.request(`/users/1/likes/${song.id}`, { method: "POST" });
  await api.request(`/users/1/likes/${song.id}`, { method: "POST" });
  assert.equal((await api.request("/users/1/likes")).data.length, 1);

  await api.request(`/users/1/likes/${song.id}`, { method: "DELETE" });
  assert.equal((await api.request("/users/1/likes")).data.length, 0);
  assert.equal((await api.request(`/users/1/likes/${song.id}`, { method: "DELETE" })).status, 404);
});

test("history: recently played is newest first, most played is ranked by count", async () => {
  const api = createLocalApi(memoryStorage());
  const a = await addSong(api, { title: "A", artist: "x" });
  const b = await addSong(api, { title: "B", artist: "x" });
  const pause = () => new Promise((resolve) => setTimeout(resolve, 5));

  await api.request(`/users/1/plays/${a.id}`, { method: "POST" });
  await pause();
  await api.request(`/users/1/plays/${b.id}`, { method: "POST" });
  await pause();
  await api.request(`/users/1/plays/${a.id}`, { method: "POST" });

  const recent = (await api.request("/users/1/recent")).data;
  assert.deepEqual(recent.map((s) => s.title), ["A", "B"]);

  const top = (await api.request("/users/1/top")).data;
  assert.equal(top[0].song.title, "A");
  assert.equal(top[0].plays, 2);
  assert.equal(top[1].plays, 1);
});

test("deleting a song removes it from playlists, likes and history", async () => {
  const api = createLocalApi(memoryStorage());
  const song = await addSong(api, { title: "Gone", artist: "x" });
  const playlist = (await api.request("/playlists", { method: "POST", body: { name: "P" } })).data;

  await api.request(`/playlists/${playlist.id}/songs/${song.id}`, { method: "POST" });
  await api.request(`/users/1/likes/${song.id}`, { method: "POST" });
  await api.request(`/users/1/plays/${song.id}`, { method: "POST" });

  assert.equal((await api.request(`/songs/${song.id}`, { method: "DELETE" })).status, 204);

  assert.equal((await api.request(`/playlists/${playlist.id}/songs`)).data.length, 0);
  assert.equal((await api.request("/users/1/likes")).data.length, 0);
  assert.equal((await api.request("/users/1/top")).data.length, 0);
  assert.equal((await api.request(`/songs/${song.id}`)).status, 404);
});

test("erasing everything empties the library; unknown addresses give 404", async () => {
  const api = createLocalApi(memoryStorage());
  await addSong(api, { title: "Temporary", artist: "x" });
  await api.eraseAll();
  assert.equal((await api.request("/songs")).data.length, 0);
  assert.equal((await api.request("/nonsense")).status, 404);
});
