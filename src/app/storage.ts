import { openDB } from "idb";
import type { TelegramClient } from "@mtcute/web";
import {
  deleteRemoteItem,
  getFirebaseConfig,
  pullAllItems,
  pushItem,
} from "./firebase";

export type Item = {
  id: string;
  name: string;
  time: number;
  size: number;
  mime: string;
  parent: string;
  star?: boolean;
  bin?: boolean;
  msg?: number;
};

export function getActiveUserId(): string {
  return localStorage.getItem("owner") || "";
}

export function makeSavedItemId(msgId: number): string {
  return `saved:${msgId}`;
}

const store = () =>
  openDB("teledrive", 1, {
    upgrade(d) {
      d.createObjectStore("entries");
      d.createObjectStore("data");
    },
  });

export async function items(): Promise<Item[]> {
  return (await store()).getAll("entries");
}

export async function save(item: Item, blob?: Blob, skipRemote = false) {
  const d = await store();
  const t = d.transaction(["entries", "data"], "readwrite");
  await Promise.all([
    t.objectStore("entries").put(item, item.id),
    blob && t.objectStore("data").put(blob, item.id),
    t.done,
  ]);
  const uid = getActiveUserId();
  if (!skipRemote && uid && getFirebaseConfig()) {
    await pushItem(uid, item).catch(() => {});
  }
}

export async function remove(id: string, skipRemote = false) {
  const d = await store();
  await d.delete("entries", id);
  await d.delete("data", id);
  const uid = getActiveUserId();
  if (!skipRemote && uid && getFirebaseConfig()) {
    await deleteRemoteItem(uid, id).catch(() => {});
  }
}

export async function syncFromCloud(userId: string): Promise<number> {
  if (!userId || !getFirebaseConfig()) return 0;
  const remote = await pullAllItems(userId);
  const local = await items();
  const localById = new Map(local.map((i) => [i.id, i]));
  let merged = 0;

  for (const r of remote) {
    const l = localById.get(r.id);
    if (!l || r.time >= l.time) {
      await save(r, undefined, true);
      merged++;
    }
  }
  const remoteIds = new Set(remote.map((r) => r.id));
  for (const l of local) {
    if (!remoteIds.has(l.id) && (l.mime === "folder" || l.msg)) {
      await pushItem(userId, l).catch(() => {});
    }
  }
  return merged;
}

let tg: TelegramClient | undefined;

export async function login(
  id: number,
  hash: string,
  phone: string,
  ask: (q: string) => Promise<string>,
) {
  const { TelegramClient, WebCryptoProvider } = await import("@mtcute/web");
  await tg?.destroy();
  tg = new TelegramClient({
    apiId: id,
    apiHash: hash,
    crypto: new WebCryptoProvider({ wasmInput: "/mtcute.wasm" }),
    disableUpdates: true,
  });
  const user = await tg.start({
    phone,
    code: () => ask("Telegram code"),
    password: () => ask("Two-step password"),
  });
  return { name: user.displayName || "Telegram", owner: String(user.id) };
}

export async function logout() {
  try {
    await tg?.logOut();
  } finally {
    await tg?.destroy();
    tg = undefined;
  }
}

export async function upload(
  f: File,
  progress: (n: number, total: number) => void,
) {
  const { InputMedia } = await import("@mtcute/web");
  if (!tg) throw Error("Connect Telegram first");
  return (
    await tg.sendMedia(
      "me",
      InputMedia.document(f, {
        fileName: f.name,
        fileMime: f.type || "application/octet-stream",
      }),
      { progressCallback: progress },
    )
  ).id;
}

export async function sync() {
  if (!tg) throw Error("Connect Telegram first");
  const uid = getActiveUserId();
  if (uid && getFirebaseConfig()) {
    await syncFromCloud(uid).catch(() => {});
  }
  const known = new Set((await items()).map((i) => i.msg).filter(Boolean));
  for await (const m of tg.iterHistory("me", { limit: 500 })) {
    const a = m.media;
    if (!a || !("fileId" in a) || known.has(m.id) || !("fileSize" in a))
      continue;
    const mime = "mimeType" in a ? String(a.mimeType) : "image/jpeg";
    const name =
      "fileName" in a && a.fileName
        ? String(a.fileName)
        : `${a.type}-${m.id}.${mime.split("/")[1] || "bin"}`;
    await save({
      id: makeSavedItemId(m.id),
      msg: m.id,
      name,
      time: m.date.getTime(),
      mime,
      size: Number(a.fileSize || 0),
      parent: "",
    });
  }
}

export async function data(i: Item): Promise<Blob> {
  if (!i.msg) {
    const blob = await (await store()).get("data", i.id);
    if (!blob) throw Error("Local file data is missing");
    return blob;
  }
  if (!tg) throw Error("Reconnect Telegram first");
  const [m] = await tg.getMessages("me", i.msg);
  const a = m?.media;
  if (!a || !("fileId" in a)) throw Error("File missing from Saved Messages");
  return new Response(tg.downloadAsStream(a), {
    headers: { "Content-Type": i.mime },
  }).blob();
}

export async function erase(i: Item): Promise<string | null> {
  let warning: string | null = null;
  if (i.msg) {
    if (!tg) {
      warning = `${i.name}: removed locally (Telegram not connected)`;
    } else {
      try {
        const [m] = await tg.getMessages("me", i.msg);
        if (m) await tg.deleteMessages([m]);
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        warning = `${i.name}: removed locally (${msg})`;
      }
    }
  }
  await remove(i.id);
  return warning;
}
