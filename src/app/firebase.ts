import type { Item } from "./storage";

export type FirebaseConfig = {
  projectId: string;
  apiKey: string;
};

export type UserProfile = {
  id: string;
  name: string;
  updatedAt: number;
};

const CONFIG_KEY = "teledrive_firebase_config";

const DEFAULT_FIREBASE_CONFIG: FirebaseConfig = {
  projectId: "teledrive-pro-2026",
  apiKey: "AIzaSyCjfYOEvHMuXppHanCp9tKW9mNmeUChYGs",
};

export function getFirebaseConfig(): FirebaseConfig | null {
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (raw === "disabled") return null;
    if (!raw) return DEFAULT_FIREBASE_CONFIG;
    const parsed = JSON.parse(raw) as FirebaseConfig;
    if (!parsed.projectId?.trim() || !parsed.apiKey?.trim()) {
      return DEFAULT_FIREBASE_CONFIG;
    }
    return {
      projectId: parsed.projectId.trim(),
      apiKey: parsed.apiKey.trim(),
    };
  } catch {
    return DEFAULT_FIREBASE_CONFIG;
  }
}

export function saveFirebaseConfig(config: FirebaseConfig) {
  localStorage.setItem(
    CONFIG_KEY,
    JSON.stringify({
      projectId: config.projectId.trim(),
      apiKey: config.apiKey.trim(),
    }),
  );
}

export function clearFirebaseConfig() {
  localStorage.setItem(CONFIG_KEY, "disabled");
}

function baseUrl(cfg: FirebaseConfig) {
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/(default)/documents`;
}

function encodeDocId(id: string) {
  return encodeURIComponent(id.replace(/[^a-zA-Z0-9:_-]/g, "_"));
}

function toValue(v: unknown): Record<string, unknown> {
  if (typeof v === "boolean") return { booleanValue: v };
  if (typeof v === "number") {
    return Number.isInteger(v)
      ? { integerValue: String(v) }
      : { doubleValue: v };
  }
  return { stringValue: String(v ?? "") };
}

function fromValue(v: Record<string, unknown> | undefined): unknown {
  if (!v) return undefined;
  if ("stringValue" in v) return String(v.stringValue);
  if ("booleanValue" in v) return Boolean(v.booleanValue);
  if ("integerValue" in v) return Number(v.integerValue);
  if ("doubleValue" in v) return Number(v.doubleValue);
  return undefined;
}

function itemToFields(item: Item): Record<string, Record<string, unknown>> {
  const fields: Record<string, Record<string, unknown>> = {
    id: toValue(item.id),
    name: toValue(item.name),
    time: toValue(item.time),
    size: toValue(item.size),
    mime: toValue(item.mime),
    parent: toValue(item.parent || ""),
    star: toValue(!!item.star),
    bin: toValue(!!item.bin),
  };
  if (item.msg !== undefined) fields.msg = toValue(item.msg);
  return fields;
}

function docToItem(doc: {
  fields?: Record<string, Record<string, unknown>>;
}): Item | null {
  const f = doc.fields;
  if (!f || !f.id || !f.name) return null;
  const item: Item = {
    id: String(fromValue(f.id) || ""),
    name: String(fromValue(f.name) || "Untitled"),
    time: Number(fromValue(f.time) || Date.now()),
    size: Number(fromValue(f.size) || 0),
    mime: String(fromValue(f.mime) || "application/octet-stream"),
    parent: String(fromValue(f.parent) || ""),
    star: Boolean(fromValue(f.star)),
    bin: Boolean(fromValue(f.bin)),
  };
  const msg = fromValue(f.msg);
  if (typeof msg === "number" && !Number.isNaN(msg)) item.msg = msg;
  return item;
}

export async function testFirebaseConnection(cfg: FirebaseConfig): Promise<void> {
  const url = `${baseUrl(cfg)}/health_check?key=${encodeURIComponent(cfg.apiKey)}`;
  const r = await fetch(url);
  if (r.status === 400) {
    throw Error("Invalid Firebase Project ID or Web API Key");
  }
  if (!r.ok && r.status !== 403 && r.status !== 404) {
    const data = await r.json().catch(() => null);
    throw Error(data?.error?.message || `Firebase connection failed (${r.status})`);
  }
}

export async function upsertProfile(profile: UserProfile): Promise<void> {
  const cfg = getFirebaseConfig();
  if (!cfg) return;
  const url = `${baseUrl(cfg)}/users/${encodeDocId(profile.id)}?key=${encodeURIComponent(cfg.apiKey)}`;
  const r = await fetch(url, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      fields: {
        id: toValue(profile.id),
        name: toValue(profile.name),
        updatedAt: toValue(profile.updatedAt),
      },
    }),
  });
  if (!r.ok) {
    const err = await r.json().catch(() => null);
    throw Error(err?.error?.message || "Failed to save profile to Firebase");
  }
}

export async function pushItem(userId: string, item: Item): Promise<void> {
  const cfg = getFirebaseConfig();
  if (!cfg || !userId) return;
  const url = `${baseUrl(cfg)}/users/${encodeDocId(userId)}/items/${encodeDocId(item.id)}?key=${encodeURIComponent(cfg.apiKey)}`;
  const r = await fetch(url, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fields: itemToFields(item) }),
  });
  if (!r.ok) {
    const err = await r.json().catch(() => null);
    throw Error(err?.error?.message || "Failed to sync item to Firebase");
  }
}

export async function deleteRemoteItem(userId: string, itemId: string): Promise<void> {
  const cfg = getFirebaseConfig();
  if (!cfg || !userId) return;
  const url = `${baseUrl(cfg)}/users/${encodeDocId(userId)}/items/${encodeDocId(itemId)}?key=${encodeURIComponent(cfg.apiKey)}`;
  const r = await fetch(url, { method: "DELETE" });
  if (!r.ok && r.status !== 404) {
    const err = await r.json().catch(() => null);
    throw Error(err?.error?.message || "Failed to delete item from Firebase");
  }
}

export async function pullAllItems(userId: string): Promise<Item[]> {
  const cfg = getFirebaseConfig();
  if (!cfg || !userId) return [];
  const results: Item[] = [];
  let pageToken = "";
  do {
    const qs = new URLSearchParams({
      key: cfg.apiKey,
      pageSize: "300",
    });
    if (pageToken) qs.set("pageToken", pageToken);
    const url = `${baseUrl(cfg)}/users/${encodeDocId(userId)}/items?${qs.toString()}`;
    const r = await fetch(url);
    if (r.status === 404) return [];
    if (!r.ok) {
      const err = await r.json().catch(() => null);
      throw Error(err?.error?.message || "Failed to load metadata from Firebase");
    }
    const data = await r.json();
    for (const doc of data.documents || []) {
      const item = docToItem(doc);
      if (item) results.push(item);
    }
    pageToken = data.nextPageToken || "";
  } while (pageToken);
  return results;
}
