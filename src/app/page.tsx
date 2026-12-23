"use client";
import { useState, useEffect, useRef } from "react";
import {
  HardDrive,
  Clock3,
  Star,
  Trash2,
  Image as Photo,
  Film,
  FileText,
  Music,
  Files,
  Settings,
  Download,
  Search,
  Menu,
  X,
  FolderPlus,
  Upload,
  ArrowDownWideNarrow,
  LayoutGrid,
  List,
  ChevronDown,
  Cloud,
  UserRound,
  Send,
  Folder,
  EllipsisVertical,
  RefreshCw,
  RotateCcw,
  PenLine,
  Share2,
  ArrowLeft,
  Smartphone,
  FolderInput,
  Check,
  Database,
} from "lucide-react";
import * as disk from "./storage";
import * as fb from "./firebase";
import type { Item } from "./storage";

const nav = [
  "My Drive",
  "Recent",
  "Starred",
  "Trash",
  "Images",
  "Videos",
  "Documents",
  "Audio",
  "Other",
];
const icons = [
  HardDrive,
  Clock3,
  Star,
  Trash2,
  Photo,
  Film,
  FileText,
  Music,
  Files,
];
const colors = ["#a05bea", "#f36f78", "#3987f5", "#ed9b33", "#16af99"];
const kind = (i: Item) =>
  i.mime.startsWith("image/")
    ? 4
    : i.mime.startsWith("video/")
      ? 5
      : i.mime.startsWith("audio/")
        ? 7
        : i.mime.startsWith("text/") ||
            /pdf|word|sheet|presentation|document|excel|csv/.test(i.mime)
          ? 6
          : 8;
const size = (n: number) =>
  n < 1024
    ? n + " B"
    : n < 1048576
      ? (n / 1024).toFixed(1) + " KB"
      : n < 1073741824
        ? (n / 1048576).toFixed(1) + " MB"
        : (n / 1073741824).toFixed(2) + " GB";
const folder = (i: Item) => i.mime === "folder";

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const step = 0x2000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode.apply(
      null,
      Array.from(bytes.subarray(i, i + step)),
    );
  }
  return btoa(binary);
}

type QueueEntry = {
  id: string;
  file: File;
  parent: string;
  progress: number;
  status: "queued" | "uploading" | "done" | "error";
  error?: string;
};

function Plane() {
  return (
    <svg viewBox="0 0 30 30" width="26" height="26">
      <path
        fill="white"
        d="M3 13 26 4q2-.7 1.5 1.7L23 26q-.4 1.5-2 .6l-8-6.2-3.8 3.2.5-6.1L22 7.8 7.7 16.2 3 14.6q-2-.8 0-1.6"
      />
    </svg>
  );
}

function Empty() {
  return (
    <svg width="150" height="110" viewBox="0 0 160 115" aria-hidden="true">
      <defs>
        <linearGradient id="front" x2=".3" y2="1">
          <stop stopColor="#83c5ff" />
          <stop offset="1" stopColor="#3487f7" />
        </linearGradient>
      </defs>
      <ellipse cx="81" cy="100" rx="53" ry="6" fill="#deecff" />
      <g transform="rotate(-7 80 58)">
        <path fill="#236de1" d="M31 41q0-8 8-8h24l9 9h48q7 0 7 7v42H31z" />
        <rect
          fill="#c6e3ff"
          x="47"
          y="27"
          width="67"
          height="55"
          rx="5"
          transform="rotate(-7 80 50)"
        />
        <rect
          x="51"
          y="22"
          width="65"
          height="59"
          rx="5"
          fill="white"
          stroke="#c9e2ff"
          transform="rotate(14 80 56)"
        />
        <path
          d="M68 32l34 9m-36-2 25 6"
          stroke="#c3dfff"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path
          fill="url(#front)"
          d="M29 55q0-6 6-6h87q7 0 7 7l-3 35q-1 7-8 7H42q-7 0-8-7z"
        />
      </g>
      <path
        fill="#67adff"
        d="M25 17l2 6 6 2-6 2-2 6-2-6-6-2 6-2zm114 10 2 7 7 2-7 2-2 7-2-7-7-2 7-2zM16 68l1.5 5 5 1.5-5 1.5-1.5 5-1.5-5-5-1.5 5-1.5z"
      />
      <circle cx="145" cy="78" r="3" fill="#aed6ff" />
      <circle cx="53" cy="12" r="2.5" fill="#86bbfb" />
    </svg>
  );
}

declare global {
  interface Window {
    Android?: {
      begin: (s: string) => void;
      write: (s: string) => void;
      finish: () => void;
      abort?: () => void;
    };
  }
}

export default function Drive() {
  const [all, set] = useState<Item[]>([]),
    [section, go] = useState(0),
    [parent, enter] = useState(""),
    [q, query] = useState(""),
    [sort, order] = useState("Last modified"),
    [grid, view] = useState(true),
    [menu, toggle] = useState(false),
    [drag, hover] = useState(false),
    [dragItemId, setDragItemId] = useState<string | null>(null),
    [dropFolderId, setDropFolderId] = useState<string | null>(null),
    [modal, show] = useState(""),
    [selected, pick] = useState<Item | null>(null),
    [checked, setChecked] = useState<Set<string>>(new Set()),
    [account, user] = useState(""),
    [fbReady, setFbReady] = useState(false),
    [busy, wait] = useState(""),
    [error, warn] = useState(""),
    [url, preview] = useState(""),
    [native, android] = useState(false),
    [share, link] = useState(""),
    [hidden, hide] = useState(false),
    [queue, setQueue] = useState<QueueEntry[]>([]);

  const input = useRef<HTMLInputElement>(null),
    search = useRef<HTMLInputElement>(null),
    answer = useRef<(s: string) => void>(() => {}),
    queueBusy = useRef(false);

  const load = async () => set(await disk.items());

  function close() {
    if (modal === "Telegram code" || modal === "Two-step password")
      answer.current("");
    show("");
    warn("");
    if (url) URL.revokeObjectURL(url);
    preview("");
    link("");
  }

  async function run(task: () => Promise<void>, msg = "Working…") {
    if (busy) return;
    wait(msg);
    warn("");
    try {
      await task();
      await load();
    } catch (e) {
      warn(e instanceof Error ? e.message : "Operation failed");
      await load().catch(() => {});
    } finally {
      wait("");
    }
  }

  async function login(
    displayName: string,
    id: number,
    hash: string,
    phone: string,
  ) {
    const { name, owner } = await disk.login(id, hash, phone, (label) =>
      new Promise((ok, no) => {
        show(label);
        answer.current = (s) => (s ? ok(s) : no(Error("Sign-in cancelled")));
      }),
    );
    const finalName = displayName.trim() || name;
    if (localStorage.getItem("owner") && localStorage.getItem("owner") !== owner) {
      for (const i of await disk.items()) if (i.msg) await disk.remove(i.id, true);
    }
    localStorage.setItem("owner", owner);
    localStorage.setItem("userName", finalName);
    localStorage.setItem("config", JSON.stringify([id, hash]));
    user(finalName);
    show("");

    if (fb.getFirebaseConfig()) {
      wait("Syncing folders from Firebase…");
      await fb
        .upsertProfile({ id: owner, name: finalName, updatedAt: Date.now() })
        .catch(() => {});
      await disk.syncFromCloud(owner).catch(() => {});
    }
    wait("Reading Saved Messages…");
    await disk.sync();
  }

  const started = useRef(false);
  useEffect(() => {
    android(!!window.Android);
    view(localStorage.getItem("view") !== "list");
    setFbReady(!!fb.getFirebaseConfig());
    load().catch(() => warn("Device storage unavailable"));

    const savedName = localStorage.getItem("userName") || "";
    const conf = localStorage.getItem("config");
    if (conf && !started.current) {
      started.current = true;
      try {
        const [id, hash] = JSON.parse(conf);
        run(async () => {
          try {
            await login(savedName, id, hash, "");
          } catch {
            localStorage.removeItem("config");
            throw Error("Session expired. Please connect Telegram again.");
          }
        }, "Reconnecting…");
      } catch {
        localStorage.removeItem("config");
      }
    }
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        search.current?.focus();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  // Non-blocking upload queue: user can create folders & browse while uploading
  useEffect(() => {
    if (queueBusy.current) return;
    const next = queue.find((item) => item.status === "queued");
    if (!next) return;

    queueBusy.current = true;
    setQueue((prev) =>
      prev.map((x) =>
        x.id === next.id ? { ...x, status: "uploading", error: undefined } : x,
      ),
    );

    (async () => {
      try {
        const f = next.file;
        const onProg = (n: number, t: number) => {
          const pct = Math.round((n / Math.max(t, 1)) * 100);
          setQueue((prev) =>
            prev.map((x) => (x.id === next.id ? { ...x, progress: pct } : x)),
          );
        };
        const msg = account ? await disk.upload(f, onProg) : undefined;
        await disk.save(
          {
            name: f.name,
            id: msg ? disk.makeSavedItemId(msg) : crypto.randomUUID(),
            msg,
            parent: next.parent,
            time: Date.now(),
            mime: f.type || "application/octet-stream",
            size: f.size,
          },
          msg ? undefined : f,
        );
        setQueue((prev) =>
          prev.map((x) =>
            x.id === next.id ? { ...x, status: "done", progress: 100 } : x,
          ),
        );
        await load();
      } catch (e) {
        const msg = e instanceof Error ? e.message : "Upload failed";
        setQueue((prev) =>
          prev.map((x) =>
            x.id === next.id ? { ...x, status: "error", error: msg } : x,
          ),
        );
      } finally {
        queueBusy.current = false;
      }
    })();
  }, [queue, account]);

  function navigate(n: number, p = "") {
    go(n);
    enter(p);
    toggle(false);
    query("");
    setChecked(new Set());
    close();
  }

  const find = (id: string) => all.find((i) => i.id === id);
  function ancestors(i: Item) {
    const list: Item[] = [];
    let p = find(i.parent);
    while (p) {
      list.push(p);
      p = find(p.parent);
    }
    return list;
  }

  const breadcrumbs: Item[] = [];
  if (parent) {
    let cur = find(parent);
    while (cur) {
      breadcrumbs.unshift(cur);
      cur = find(cur.parent);
    }
  }

  const activeItems = all.filter(
    (i) => !i.bin && !ancestors(i).some((p) => p.bin),
  );
  const totalFolders = activeItems.filter(folder).length;
  const totalFiles = activeItems.filter((i) => !folder(i)).length;
  const totalBytes = activeItems.reduce(
    (n, i) => n + (folder(i) ? 0 : i.size),
    0,
  );

  const visible = all
    .filter(
      (i) =>
        (section === 3 ? !!i.bin : !i.bin && !ancestors(i).some((p) => p.bin)) &&
        (!q || i.name.toLowerCase().includes(q.toLowerCase())) &&
        (section === 0
          ? q || i.parent === parent
          : section === 1
            ? !folder(i)
            : section === 2
              ? i.star
              : section === 3 || (!folder(i) && kind(i) === section)),
    )
    .sort((a, b) =>
      sort === "Name"
        ? a.name.localeCompare(b.name)
        : sort === "Size"
          ? b.size - a.size
          : b.time - a.time,
    );

  function add(files: File[]) {
    if (!files.length) return;
    const entries: QueueEntry[] = files.map((file) => ({
      id: crypto.randomUUID(),
      file,
      parent,
      progress: 0,
      status: "queued",
    }));
    setQueue((prev) => [...prev, ...entries]);
  }

  async function saveImmediate(i: Item) {
    await disk.save(i);
    await load();
    close();
  }

  function update(i: Item) {
    run(async () => {
      await disk.save(i);
      close();
    });
  }

  function toggleCheck(id: string) {
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function open(i: Item) {
    pick(i);
    if (i.bin) return show("Options");
    if (folder(i)) return navigate(0, i.id);
    run(async () => {
      const b = await disk.data(i);
      preview(URL.createObjectURL(b));
      show("Preview");
    }, "Opening file…");
  }

  async function download(i: Item) {
    const b = await disk.data(i);
    const a = window.Android;
    if (a) {
      a.begin(i.name);
      try {
        for (let offset = 0; offset < b.size; offset += 32768) {
          const bytes = new Uint8Array(
            await b.slice(offset, offset + 32768).arrayBuffer(),
          );
          a.write(bytesToBase64(bytes));
        }
        a.finish();
      } catch (err) {
        a.abort?.();
        throw err;
      }
    } else {
      const el = document.createElement("a");
      el.href = URL.createObjectURL(b);
      el.download = i.name;
      el.click();
      setTimeout(() => URL.revokeObjectURL(el.href), 30000);
    }
  }

  async function bulkDownload() {
    const files = visible.filter((i) => checked.has(i.id) && !folder(i));
    if (!files.length) return warn("Select at least one file to download.");
    run(async () => {
      for (let idx = 0; idx < files.length; idx++) {
        wait(`Downloading ${idx + 1}/${files.length}: ${files[idx].name}`);
        await download(files[idx]);
      }
      setChecked(new Set());
    }, `Downloading ${files.length} files…`);
  }

  async function bulkUpdate(patch: Partial<Item>) {
    const targets = all.filter((i) => checked.has(i.id));
    if (!targets.length) return;
    run(async () => {
      for (const t of targets) {
        await disk.save({ ...t, ...patch, time: Date.now() });
      }
      setChecked(new Set());
    }, "Updating selected items…");
  }

  async function bulkDelete() {
    const targets = all.filter((i) => checked.has(i.id));
    if (!targets.length) return;
    run(async () => {
      const warnings: string[] = [];
      for (const target of targets) {
        for (const child of all
          .filter((i) => ancestors(i).includes(target))
          .sort((a, b) => ancestors(b).length - ancestors(a).length)) {
          const w = await disk.erase(child);
          if (w) warnings.push(w);
        }
        const w = await disk.erase(target);
        if (w) warnings.push(w);
      }
      setChecked(new Set());
      if (warnings.length) warn(warnings[0]);
    }, "Deleting selected items…");
  }

  async function moveIntoFolder(sourceId: string, targetFolderId: string) {
    if (sourceId === targetFolderId) return;
    const src = find(sourceId);
    const dst = find(targetFolderId);
    if (!src || !dst || !folder(dst)) return;
    if (ancestors(dst).some((p) => p.id === src.id)) return;
    await disk.save({ ...src, parent: targetFolderId, time: Date.now() });
    await load();
  }

  const s = selected;
  const home = section === 0 && !parent && !q;
  const connect = (
    <button className="primary" onClick={() => show("Connect Telegram")}>
      <Plane />
      Connect Telegram
    </button>
  );
  const upload = (
    <button className="primary" onClick={() => input.current?.click()}>
      <Upload />
      Upload
    </button>
  );

  return (
    <div
      className="shell"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          close();
          toggle(false);
        }
      }}
    >
      {menu && <div className="veil" onClick={() => toggle(false)} />}
      <aside className={menu ? "active" : ""}>
        <button className="brand" onClick={() => navigate(0)}>
          <b>
            <Plane />
          </b>
          TeleDrive
        </button>
        <nav>
          {nav.map((label, k) => {
            const Icon = icons[k];
            return (
              <div key={label}>
                {k === 4 && <h5>File types</h5>}
                <button
                  className={section === k ? "current" : ""}
                  onClick={() => navigate(k)}
                >
                  <Icon color={colors[k - 4]} />
                  {label}
                </button>
              </div>
            );
          })}
        </nav>
        <footer>
          <button
            onClick={() => {
              toggle(false);
              show("Firebase Cloud Sync");
            }}
          >
            <Database />
            Firebase Sync
          </button>
          <button
            onClick={() => {
              toggle(false);
              show("Settings");
            }}
          >
            <Settings />
            Settings
          </button>
          {!native && (
            <a className="apk" href="/TeleDrive.apk" download>
              <Smartphone />
              Get Android app
              <Download size={16} />
            </a>
          )}
        </footer>
      </aside>

      <div className="workspace">
        <header>
          <button
            className="mobile"
            aria-label="Menu"
            onClick={() => toggle(true)}
          >
            <Menu />
          </button>
          <label className="search">
            <Search />
            <input
              ref={search}
              value={q}
              onChange={(e) => query(e.target.value)}
              placeholder="Search files and folders"
            />
            {q ? (
              <button onClick={() => query("")}>
                <X />
              </button>
            ) : (
              !native && <kbd>⌘ K</kbd>
            )}
          </label>
          <button className="status" onClick={() => show("Settings")}>
            <Cloud />
            <span>{account || "Local mode"}</span>
          </button>
          <button
            className="profile"
            aria-label="Account settings"
            onClick={() => show("Settings")}
          >
            {account ? account[0].toUpperCase() : <UserRound />}
          </button>
        </header>

        <main
          onDragOver={(e) => {
            if (dragItemId) return;
            e.preventDefault();
            hover(true);
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node))
              hover(false);
          }}
          onDrop={(e) => {
            if (dragItemId) return;
            e.preventDefault();
            hover(false);
            add(Array.from(e.dataTransfer.files));
          }}
        >
          <input
            hidden
            type="file"
            multiple
            ref={input}
            onChange={(e) => {
              add(Array.from(e.target.files || []));
              e.target.value = "";
            }}
          />

          <div className="title">
            {parent && (
              <button
                aria-label="Back"
                onClick={() => navigate(0, find(parent)?.parent)}
              >
                <ArrowLeft />
              </button>
            )}
            <h1>{find(parent)?.name || nav[section]}</h1>
            {section !== 3 && (
              <>
                <button className="outline" onClick={() => show("New folder")}>
                  <FolderPlus />
                  New folder
                </button>
                {upload}
              </>
            )}
          </div>

          {section === 0 && (parent || breadcrumbs.length > 0) && (
            <div className="crumbs">
              <button onClick={() => navigate(0, "")}>My Drive</button>
              {breadcrumbs.map((b) => (
                <span key={b.id}>
                  <span className="sep">/</span>
                  <button onClick={() => navigate(0, b.id)}>{b.name}</button>
                </span>
              ))}
            </div>
          )}

          <div className="stats-bar">
            <span>
              Files: <b>{totalFiles}</b>
            </span>
            <span>
              Folders: <b>{totalFolders}</b>
            </span>
            <span>
              Storage used: <b>{size(totalBytes)}</b>
            </span>
            <span className={`fb-badge ${fbReady ? "" : "off"}`}>
              <Database size={12} />
              {fbReady ? "Firebase Sync On" : "Firebase Off"}
            </span>
          </div>

          {home && !account && !hidden && (
            <section className="hero">
              <button
                className="dismiss"
                aria-label="Dismiss"
                onClick={() => hide(true)}
              >
                <X />
              </button>
              <h2>Connect your Telegram</h2>
              <p>
                Store files in your Telegram cloud (Saved Messages)
                <br className="wide" /> with folders synced permanently in
                Firebase.
              </p>
              {connect}
              <button
                className="outline"
                onClick={() => show("Firebase Cloud Sync")}
              >
                Configure Firebase
              </button>
            </section>
          )}

          {checked.size > 0 && (
            <div className="bulk-bar">
              <b>{checked.size} selected</b>
              <button onClick={bulkDownload}>
                <Download size={14} /> Bulk Download
              </button>
              {section === 3 ? (
                <>
                  <button onClick={() => bulkUpdate({ bin: false })}>
                    <RotateCcw size={14} /> Restore
                  </button>
                  <button onClick={bulkDelete}>
                    <Trash2 size={14} /> Delete Forever
                  </button>
                </>
              ) : (
                <>
                  <button onClick={() => bulkUpdate({ star: true })}>
                    <Star size={14} /> Star
                  </button>
                  <button onClick={() => bulkUpdate({ bin: true })}>
                    <Trash2 size={14} /> Trash
                  </button>
                </>
              )}
              <button onClick={() => setChecked(new Set())}>Clear</button>
            </div>
          )}

          <div className="tools">
            <h3>
              {q
                ? "Search results"
                : section === 0
                  ? "All files"
                  : nav[section]}
            </h3>
            <small>{visible.length}</small>
            {visible.length > 0 && (
              <button
                className="outline"
                style={{ padding: "4px 10px", fontSize: 12 }}
                onClick={() => {
                  if (checked.size === visible.length) setChecked(new Set());
                  else setChecked(new Set(visible.map((v) => v.id)));
                }}
              >
                {checked.size === visible.length ? "Unselect all" : "Select all"}
              </button>
            )}
            <label className="sort">
              <ArrowDownWideNarrow />
              <span>{sort}</span>
              <ChevronDown size={15} />
              <select
                aria-label="Sort files"
                value={sort}
                onChange={(e) => order(e.target.value)}
              >
                {["Last modified", "Name", "Size"].map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            <div className="switch">
              {[LayoutGrid, List].map((Icon, k) => (
                <button
                  key={k}
                  aria-label={k ? "List view" : "Grid view"}
                  className={grid === !k ? "on" : ""}
                  onClick={() => {
                    view(!k);
                    localStorage.setItem("view", k ? "list" : "grid");
                  }}
                >
                  <Icon />
                </button>
              ))}
            </div>
          </div>

          {!visible.length || drag ? (
            <div className={"empty " + (drag ? "drag" : "")}>
              <Empty />
              <h2>
                {drag
                  ? "Drop files here"
                  : q
                    ? "No matching files"
                    : section === 3
                      ? "Trash is empty"
                      : section === 2
                        ? "No starred files"
                        : section === 0
                          ? "No files yet"
                          : `No ${nav[section].toLowerCase()} files`}
              </h2>
              <p>
                {q ? (
                  "Try another file name."
                ) : section === 3 ? (
                  "Deleted items will appear here."
                ) : section === 2 ? (
                  "Star a file or folder to find it here."
                ) : (
                  <>
                    {native
                      ? "Tap Upload or "
                      : "Drag and drop files here or "}
                    <button onClick={() => input.current?.click()}>
                      browse files
                    </button>
                  </>
                )}
              </p>
            </div>
          ) : (
            <div className={grid ? "grid" : "rows"}>
              {visible.map((i) => {
                const Icon = folder(i) ? Folder : icons[kind(i)];
                const isSel = checked.has(i.id);
                const isDrop = dropFolderId === i.id;
                return (
                  <article
                    key={i.id}
                    draggable={!native && section !== 3}
                    className={`${isSel ? "selected" : ""} ${isDrop ? "drop-target" : ""}`}
                    onDragStart={() => setDragItemId(i.id)}
                    onDragEnd={() => {
                      setDragItemId(null);
                      setDropFolderId(null);
                    }}
                    onDragOver={(e) => {
                      if (folder(i) && dragItemId && dragItemId !== i.id) {
                        e.preventDefault();
                        setDropFolderId(i.id);
                      }
                    }}
                    onDragLeave={() => {
                      if (dropFolderId === i.id) setDropFolderId(null);
                    }}
                    onDrop={(e) => {
                      if (folder(i) && dragItemId && dragItemId !== i.id) {
                        e.preventDefault();
                        e.stopPropagation();
                        moveIntoFolder(dragItemId, i.id);
                        setDragItemId(null);
                        setDropFolderId(null);
                      }
                    }}
                  >
                    <input
                      type="checkbox"
                      className="sel-box"
                      checked={isSel}
                      aria-label={"Select " + i.name}
                      onChange={() => toggleCheck(i.id)}
                    />
                    <button className="item" onClick={() => open(i)}>
                      <Icon
                        color={folder(i) ? "#368bf3" : colors[kind(i) - 4]}
                      />
                      <div>
                        <strong>
                          {i.star ? "★ " : ""}
                          {i.name}
                        </strong>
                        <p>
                          {folder(i) ? "Folder" : size(i.size)} ·{" "}
                          {new Date(i.time).toLocaleDateString()}{" "}
                          {i.msg ? " · Telegram" : ""}
                        </p>
                      </div>
                    </button>
                    <button
                      className="more"
                      aria-label={"Options for " + i.name}
                      onClick={() => {
                        pick(i);
                        show("Options");
                      }}
                    >
                      <EllipsisVertical />
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </main>
      </div>

      {queue.length > 0 && (
        <div className="queue-panel">
          <header>
            <span>
              Upload Queue ({queue.filter((x) => x.status === "done").length}/
              {queue.length})
            </span>
            <button
              style={{
                background: "none",
                border: 0,
                cursor: "pointer",
                color: "#5a6b82",
                fontSize: 11,
              }}
              onClick={() =>
                setQueue((prev) =>
                  prev.filter(
                    (x) => x.status === "queued" || x.status === "uploading",
                  ),
                )
              }
            >
              Clear finished
            </button>
          </header>
          {queue.map((item) => (
            <div className="queue-item" key={item.id}>
              <div className="row">
                <span
                  style={{
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {item.file.name}
                </span>
                {item.status === "error" ? (
                  <button
                    style={{
                      background: "none",
                      border: 0,
                      color: "#1d75e9",
                      cursor: "pointer",
                      fontSize: 11,
                    }}
                    onClick={() =>
                      setQueue((prev) =>
                        prev.map((x) =>
                          x.id === item.id
                            ? { ...x, status: "queued", progress: 0 }
                            : x,
                        ),
                      )
                    }
                  >
                    Retry
                  </button>
                ) : (
                  <span style={{ color: "#5a6b82" }}>
                    {item.status === "done"
                      ? "Done"
                      : item.status === "uploading"
                        ? `${item.progress}%`
                        : "Queued"}
                  </span>
                )}
              </div>
              {item.status === "error" ? (
                <div style={{ color: "#d32f2f", fontSize: 11 }}>
                  {item.error}
                </div>
              ) : (
                <div className="queue-bar">
                  <i style={{ width: `${item.progress}%` }} />
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {modal && (
        <div
          className="overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) close();
          }}
        >
          <section
            className="dialog"
            role="dialog"
            aria-modal="true"
            data-auth={
              ["Telegram code", "Two-step password"].includes(modal)
                ? "true"
                : "false"
            }
          >
            <button className="dismiss" aria-label="Close" onClick={close}>
              <X />
            </button>
            <h2>{["Options", "Preview"].includes(modal) ? s?.name : modal}</h2>

            {modal === "Firebase Cloud Sync" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const d = new FormData(e.currentTarget);
                  const projectId = String(d.get("projectId")).trim();
                  const apiKey = String(d.get("apiKey")).trim();
                  run(async () => {
                    await fb.testFirebaseConnection({ projectId, apiKey });
                    fb.saveFirebaseConfig({ projectId, apiKey });
                    setFbReady(true);
                    const uid = disk.getActiveUserId();
                    if (uid) await disk.syncFromCloud(uid);
                    show("");
                  }, "Testing Firebase…");
                }}
              >
                <p>
                  Enter your Firebase Project ID and Web API Key so folders and
                  metadata stay synced across devices. Your Telegram API hash
                  and session stay strictly on this device.
                </p>
                <input
                  name="projectId"
                  required
                  defaultValue={fb.getFirebaseConfig()?.projectId || ""}
                  placeholder="Firebase Project ID"
                />
                <input
                  name="apiKey"
                  type="password"
                  required
                  defaultValue={fb.getFirebaseConfig()?.apiKey || ""}
                  placeholder="Firebase Web API Key"
                />
                <button className="primary" disabled={!!busy}>
                  Save &amp; Test Firebase
                </button>
                {fbReady && (
                  <>
                    <button
                      type="button"
                      className="outline"
                      onClick={() =>
                        run(async () => {
                          const uid = disk.getActiveUserId();
                          if (!uid)
                            throw Error("Connect Telegram first to sync.");
                          await disk.syncFromCloud(uid);
                        }, "Syncing with Firebase…")
                      }
                    >
                      <RefreshCw size={15} /> Sync Now
                    </button>
                    <button
                      type="button"
                      className="outline"
                      onClick={() => {
                        fb.clearFirebaseConfig();
                        setFbReady(false);
                        show("");
                      }}
                    >
                      Disconnect Firebase
                    </button>
                  </>
                )}
              </form>
            )}

            {modal === "Settings" && (
              <>
                <p>
                  {account
                    ? `Connected: ${account}. Files are stored in your Telegram Saved Messages. ${
                        fbReady
                          ? "Folders & metadata sync to Firebase Firestore."
                          : "Connect Firebase to back up folders across devices."
                      }`
                    : "Local mode stores files on this device only. Connect Telegram and Firebase for cloud storage and permanent folders."}
                </p>
                <p>
                  Local files:{" "}
                  {size(all.reduce((n, i) => n + (i.msg ? 0 : i.size), 0))}
                </p>
                <button
                  className="outline"
                  onClick={() => show("Firebase Cloud Sync")}
                >
                  <Database /> Firebase Cloud Sync (
                  {fbReady ? "Active" : "Setup"})
                </button>
                {account ? (
                  <>
                    <button
                      className="primary"
                      onClick={() => {
                        close();
                        run(disk.sync, "Refreshing…");
                      }}
                    >
                      <RefreshCw />
                      Refresh Saved Messages &amp; Cloud
                    </button>
                    <button
                      className="outline"
                      onClick={() =>
                        run(async () => {
                          await disk.logout();
                          localStorage.removeItem("config");
                          for (const i of all)
                            if (i.msg) await disk.remove(i.id, true);
                          user("");
                          navigate(0);
                        })
                      }
                    >
                      Disconnect Telegram
                    </button>
                  </>
                ) : (
                  connect
                )}
                {!native && (
                  <a href="/TeleDrive-source.zip" download>
                    <Download />
                    Download project source
                  </a>
                )}
              </>
            )}

            {modal === "Connect Telegram" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const d = new FormData(e.currentTarget);
                  run(
                    () =>
                      login(
                        String(d.get("name")).trim(),
                        Number(d.get("id")),
                        String(d.get("hash")).trim(),
                        String(d.get("phone")).trim(),
                      ),
                    "Connecting…",
                  );
                }}
              >
                <p>
                  Create an app under API development tools at{" "}
                  <a
                    href="https://my.telegram.org"
                    target={native ? "_self" : "_blank"}
                    rel="noreferrer"
                  >
                    my.telegram.org
                  </a>
                  . Sign in directly with Telegram. Your API hash and session
                  stay on this device.
                </p>
                <input
                  name="name"
                  required
                  defaultValue={localStorage.getItem("userName") || ""}
                  placeholder="Your Name"
                />
                <input
                  name="id"
                  required
                  type="number"
                  min="1"
                  placeholder="API ID"
                />
                <input
                  name="hash"
                  type="password"
                  required
                  placeholder="API hash"
                />
                <input
                  name="phone"
                  type="tel"
                  required
                  placeholder="Phone with country code (+…)"
                />
                <button disabled={!!busy} className="primary">
                  Continue
                </button>
              </form>
            )}

            {[
              "New folder",
              "Rename",
              "Telegram code",
              "Two-step password",
            ].includes(modal) && (
              <form
                key={modal}
                onSubmit={async (e) => {
                  e.preventDefault();
                  const v = String(new FormData(e.currentTarget).get("v"));
                  if (modal === "New folder" || modal === "Rename") {
                    if (!v.trim()) return;
                    if (modal === "Rename" && s) {
                      await saveImmediate({
                        ...s,
                        name: v.trim(),
                        time: Date.now(),
                      });
                    } else {
                      await saveImmediate({
                        id: crypto.randomUUID(),
                        name: v.trim(),
                        mime: "folder",
                        size: 0,
                        time: Date.now(),
                        parent,
                      });
                      if (section !== 0) navigate(0, parent);
                    }
                  } else {
                    show("");
                    answer.current(v);
                  }
                }}
              >
                <input
                  required
                  autoFocus
                  name="v"
                  type={modal === "Two-step password" ? "password" : "text"}
                  defaultValue={modal === "Rename" ? s?.name : ""}
                  placeholder={modal === "New folder" ? "Folder name" : modal}
                />
                <button className="primary">
                  {modal === "New folder" ? "Create folder" : "Continue"}
                </button>
              </form>
            )}

            {s && modal === "Options" && (
              <div className="actions">
                {s.bin ? (
                  <>
                    <button onClick={() => update({ ...s, bin: false })}>
                      <RotateCcw />
                      Restore
                    </button>
                    <button onClick={() => show("Delete permanently?")}>
                      <Trash2 />
                      Delete permanently
                    </button>
                  </>
                ) : (
                  <>
                    <button onClick={() => update({ ...s, star: !s.star })}>
                      <Star />
                      {s.star ? "Unstar" : "Star"}
                    </button>
                    <button onClick={() => show("Rename")}>
                      <PenLine />
                      Rename
                    </button>
                    <button onClick={() => show("Move to")}>
                      <FolderInput />
                      Move
                    </button>
                    {!folder(s) && (
                      <>
                        <button onClick={() => run(() => download(s))}>
                          <Download />
                          Download
                        </button>
                        {!native && s.size <= 3000000 && (
                          <button onClick={() => show("Share link")}>
                            <Share2 />
                            Share link
                          </button>
                        )}
                        {account && !s.msg && (
                          <button
                            onClick={() =>
                              run(async () => {
                                const msg = await disk.upload(
                                  new File([await disk.data(s)], s.name, {
                                    type: s.mime,
                                  }),
                                  () => {},
                                );
                                await disk.save({
                                  ...s,
                                  id: disk.makeSavedItemId(msg),
                                  msg,
                                });
                                await disk.remove(s.id);
                                close();
                              }, "Uploading to Telegram…")
                            }
                          >
                            <Send />
                            Copy to Telegram
                          </button>
                        )}
                      </>
                    )}
                    <button onClick={() => update({ ...s, bin: true })}>
                      <Trash2 />
                      Move to trash
                    </button>
                  </>
                )}
              </div>
            )}

            {s && modal === "Delete permanently?" && (
              <>
                <p>
                  {folder(s) ? "All contents will also be removed. " : ""}This
                  also deletes linked messages from Telegram and Firebase. This
                  cannot be undone.
                </p>
                <button
                  className="primary"
                  onClick={() =>
                    run(async () => {
                      const warnings: string[] = [];
                      for (const i of all
                        .filter((i) => ancestors(i).includes(s))
                        .sort(
                          (a, b) => ancestors(b).length - ancestors(a).length,
                        )) {
                        const w = await disk.erase(i);
                        if (w) warnings.push(w);
                      }
                      const w = await disk.erase(s);
                      if (w) warnings.push(w);
                      close();
                      if (warnings.length) warn(warnings[0]);
                    })
                  }
                >
                  Delete permanently
                </button>
              </>
            )}

            {s && modal === "Move to" && (
              <div className="actions">
                {[
                  { id: "", name: "My Drive" },
                  ...all.filter(
                    (i) =>
                      folder(i) &&
                      !i.bin &&
                      i !== s &&
                      i.id !== s.id &&
                      !ancestors(i).some((p) => p.bin || p.id === s.id),
                  ),
                ].map((i) => (
                  <button
                    key={i.id}
                    onClick={() => update({ ...s, parent: i.id })}
                  >
                    <Folder />
                    {i.name}
                    {i.id === s.parent && <Check />}
                  </button>
                ))}
              </div>
            )}

            {s &&
              modal === "Share link" &&
              (share ? (
                <>
                  <input
                    readOnly
                    value={share}
                    onFocus={(e) => e.target.select()}
                  />
                  <button
                    className="primary"
                    onClick={() =>
                      run(async () => {
                        await navigator.clipboard.writeText(share);
                        close();
                      })
                    }
                  >
                    Copy link
                  </button>
                </>
              ) : (
                <>
                  <p>
                    Upload a copy to this server? Anyone with the link can
                    download it for 24 hours.
                  </p>
                  <button
                    className="primary"
                    onClick={() =>
                      run(async () => {
                        const r = await fetch(
                          "/api/share?name=" + encodeURIComponent(s.name),
                          {
                            method: "POST",
                            headers: { "x-drive": "share" },
                            body: await disk.data(s),
                          },
                        );
                        if (!r.ok)
                          throw Error("Link unavailable. Limit: 3 MB.");
                        link(
                          location.origin +
                            "/api/share?id=" +
                            (await r.json()).id,
                        );
                      })
                    }
                  >
                    Create link
                  </button>
                </>
              ))}

            {s && modal === "Preview" && (
              <>
                {kind(s) === 4 ? (
                  <img src={url} alt={s.name} />
                ) : kind(s) === 5 ? (
                  <video src={url} controls />
                ) : kind(s) === 7 ? (
                  <audio src={url} controls />
                ) : s.mime === "application/pdf" && !native ? (
                  <iframe title="PDF" sandbox="" src={url} />
                ) : (
                  <p>
                    {s.mime} · {size(s.size)}
                  </p>
                )}
                <button
                  className="primary"
                  onClick={() => run(() => download(s))}
                >
                  <Download />
                  Download
                </button>
              </>
            )}
          </section>
        </div>
      )}

      {(error || busy) &&
        !["Telegram code", "Two-step password"].includes(modal) && (
          <div className="toast" role="status">
            {error || busy}
            {error && (
              <button onClick={() => warn("")}>
                <X />
              </button>
            )}
          </div>
        )}
    </div>
  );
}
