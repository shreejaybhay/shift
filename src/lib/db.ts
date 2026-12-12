import type {
  Account,
  BackupPayload,
  RotationEvent,
  RotationEventType,
  ServiceSlot,
} from "@/types/rotation";

const DB_NAME = "shift-jammify-db";
const DB_VERSION = 1;
const STORE_ACCOUNTS = "accounts";
const STORE_EVENTS = "events";

function ensureClient(): IDBFactory {
  if (typeof window === "undefined" || !window.indexedDB) {
    throw new Error("IndexedDB is only available in the browser.");
  }
  return window.indexedDB;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const idb = ensureClient();
    const request = idb.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_ACCOUNTS)) {
        const accountStore = db.createObjectStore(STORE_ACCOUNTS, {
          keyPath: "id",
        });
        accountStore.createIndex("email", "email", { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_EVENTS)) {
        const eventStore = db.createObjectStore(STORE_EVENTS, {
          keyPath: "id",
        });
        eventStore.createIndex("loggedAt", "loggedAt", { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("Failed to open IndexedDB."));
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Transaction failed."));
    tx.onabort = () => reject(tx.error ?? new Error("Transaction aborted."));
  });
}

function reqPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("IndexedDB request failed."));
  });
}

export function createId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export async function getAllAccounts(): Promise<Account[]> {
  const db = await openDatabase();
  try {
    const tx = db.transaction(STORE_ACCOUNTS, "readonly");
    const store = tx.objectStore(STORE_ACCOUNTS);
    const items = await reqPromise<Account[]>(store.getAll());
    await txDone(tx);
    return items;
  } finally {
    db.close();
  }
}

export async function getAllEvents(): Promise<RotationEvent[]> {
  const db = await openDatabase();
  try {
    const tx = db.transaction(STORE_EVENTS, "readonly");
    const store = tx.objectStore(STORE_EVENTS);
    const items = await reqPromise<RotationEvent[]>(store.getAll());
    await txDone(tx);
    return items.sort((a, b) => b.loggedAt - a.loggedAt);
  } finally {
    db.close();
  }
}

function makeEvent(
  account: Account,
  type: RotationEventType,
  timestamp: number,
  note?: string
): RotationEvent {
  return {
    id: createId(),
    accountId: account.id,
    email: account.email,
    type,
    timestamp,
    loggedAt: Date.now(),
    note,
  };
}

export async function addAccount(input: {
  email: string;
  label?: string;
  initialState: "ready" | "active" | "cooling" | "protected";
  activeSlot?: ServiceSlot;
  limitHitAt?: number;
  activatedAt?: number;
}): Promise<Account> {
  const now = Date.now();
  const slot: ServiceSlot = input.activeSlot ?? "app";
  const db = await openDatabase();
  try {
    const tx = db.transaction([STORE_ACCOUNTS, STORE_EVENTS], "readwrite");
    const accountStore = tx.objectStore(STORE_ACCOUNTS);
    const eventStore = tx.objectStore(STORE_EVENTS);

    // If setting this new account as active, deactivate only the account in the same slot
    if (input.initialState === "active") {
      const existing = await reqPromise<Account[]>(accountStore.getAll());
      for (const item of existing) {
        const itemSlot = item.activeSlot ?? "app";
        if (item.isActive && itemSlot === slot) {
          accountStore.put({
            ...item,
            isActive: false,
            activeSlot: undefined,
            updatedAt: now,
          });
        }
      }
    }

    const activatedAt =
      input.initialState === "active"
        ? (input.activatedAt ?? now)
        : undefined;

    const account: Account = {
      id: createId(),
      email: input.email.trim(),
      label: input.label?.trim() || undefined,
      isActive: input.initialState === "active",
      activeSlot: input.initialState === "active" ? slot : undefined,
      isProtected: input.initialState === "protected",
      activatedAt,
      limitHitAt:
        input.initialState === "cooling"
          ? (input.limitHitAt ?? now)
          : undefined,
      createdAt: now,
      updatedAt: now,
    };

    accountStore.put(account);
    eventStore.put(
      makeEvent(
        account,
        "added",
        account.limitHitAt ?? activatedAt ?? now,
        account.isActive
          ? `Added as active (${slot === "api" ? "Jammify API" : "Jammify App"})`
          : account.isProtected
            ? "Added as protected"
            : undefined
      )
    );

    await txDone(tx);
    return account;
  } finally {
    db.close();
  }
}

export async function updateAccountDetails(
  id: string,
  updates: {
    email: string;
    label?: string;
    activatedAt?: number;
    activeSlot?: ServiceSlot;
    isProtected?: boolean;
  }
): Promise<void> {
  const now = Date.now();
  const db = await openDatabase();
  try {
    const tx = db.transaction(STORE_ACCOUNTS, "readwrite");
    const store = tx.objectStore(STORE_ACCOUNTS);
    const existing = await reqPromise<Account | undefined>(store.get(id));
    if (!existing) throw new Error("Account not found.");

    const nextProtected =
      typeof updates.isProtected === "boolean"
        ? updates.isProtected
        : existing.isProtected;

    const nextSlot =
      existing.isActive && !nextProtected
        ? (updates.activeSlot ?? existing.activeSlot ?? "app")
        : undefined;

    if (existing.isActive && !nextProtected && nextSlot) {
      const all = await reqPromise<Account[]>(store.getAll());
      for (const item of all) {
        if (
          item.id !== id &&
          item.isActive &&
          (item.activeSlot ?? "app") === nextSlot
        ) {
          store.put({
            ...item,
            isActive: false,
            activeSlot: undefined,
            updatedAt: now,
          });
        }
      }
    }

    store.put({
      ...existing,
      email: updates.email.trim(),
      label: updates.label?.trim() || undefined,
      isProtected: nextProtected,
      isActive: nextProtected ? false : existing.isActive,
      activeSlot: nextSlot,
      activatedAt:
        existing.isActive && !nextProtected && typeof updates.activatedAt === "number"
          ? updates.activatedAt
          : existing.activatedAt,
      updatedAt: now,
    });
    await txDone(tx);
  } finally {
    db.close();
  }
}

export async function setAccountProtected(
  accountId: string,
  isProtected: boolean
): Promise<void> {
  const now = Date.now();
  const db = await openDatabase();
  try {
    const tx = db.transaction([STORE_ACCOUNTS, STORE_EVENTS], "readwrite");
    const accountStore = tx.objectStore(STORE_ACCOUNTS);
    const eventStore = tx.objectStore(STORE_EVENTS);
    const existing = await reqPromise<Account | undefined>(
      accountStore.get(accountId)
    );
    if (!existing) throw new Error("Account not found.");

    const updated: Account = {
      ...existing,
      isProtected,
      isActive: isProtected ? false : existing.isActive,
      updatedAt: now,
    };
    accountStore.put(updated);
    eventStore.put(
      makeEvent(updated, isProtected ? "protected" : "unprotected", now)
    );
    await txDone(tx);
  } finally {
    db.close();
  }
}

export async function deleteAccount(id: string): Promise<void> {
  const db = await openDatabase();
  try {
    const tx = db.transaction(STORE_ACCOUNTS, "readwrite");
    tx.objectStore(STORE_ACCOUNTS).delete(id);
    await txDone(tx);
  } finally {
    db.close();
  }
}

export async function setAccountActive(
  accountId: string,
  slot: ServiceSlot = "app"
): Promise<void> {
  const now = Date.now();
  const db = await openDatabase();
  try {
    const tx = db.transaction([STORE_ACCOUNTS, STORE_EVENTS], "readwrite");
    const accountStore = tx.objectStore(STORE_ACCOUNTS);
    const eventStore = tx.objectStore(STORE_EVENTS);
    const all = await reqPromise<Account[]>(accountStore.getAll());

    let target: Account | undefined;
    for (const item of all) {
      if (item.id === accountId) {
        target = {
          ...item,
          isActive: true,
          activeSlot: slot,
          isProtected: false,
          activatedAt: now,
          limitHitAt: undefined,
          updatedAt: now,
        };
        accountStore.put(target);
      } else if (item.isActive && (item.activeSlot ?? "app") === slot) {
        accountStore.put({
          ...item,
          isActive: false,
          activeSlot: undefined,
          updatedAt: now,
        });
      }
    }

    if (!target) throw new Error("Account not found.");
    eventStore.put(
      makeEvent(
        target,
        "activated",
        now,
        slot === "api" ? "Jammify API (14d)" : "Jammify App (7d)"
      )
    );
    await txDone(tx);
  } finally {
    db.close();
  }
}

export async function markLimitHitAndRotate(params: {
  accountId: string;
  limitHitAt: number;
  nextActiveAccountId?: string | null;
  note?: string;
}): Promise<void> {
  const now = Date.now();
  const db = await openDatabase();
  try {
    const tx = db.transaction([STORE_ACCOUNTS, STORE_EVENTS], "readwrite");
    const accountStore = tx.objectStore(STORE_ACCOUNTS);
    const eventStore = tx.objectStore(STORE_EVENTS);
    const all = await reqPromise<Account[]>(accountStore.getAll());

    const hitTarget = all.find((a) => a.id === params.accountId);
    if (!hitTarget) throw new Error("Account not found.");

    const targetSlot: ServiceSlot = hitTarget.activeSlot ?? "app";

    const updatedHit: Account = {
      ...hitTarget,
      isActive: false,
      activeSlot: undefined,
      limitHitAt: params.limitHitAt,
      updatedAt: now,
    };
    accountStore.put(updatedHit);

    const nextTarget =
      params.nextActiveAccountId &&
      params.nextActiveAccountId !== params.accountId
        ? all.find((a) => a.id === params.nextActiveAccountId)
        : undefined;

    if (nextTarget) {
      for (const item of all) {
        if (
          item.id !== params.accountId &&
          item.isActive &&
          (item.activeSlot ?? "app") === targetSlot &&
          item.id !== nextTarget.id
        ) {
          accountStore.put({
            ...item,
            isActive: false,
            activeSlot: undefined,
            updatedAt: now,
          });
        }
      }
      const activatedNext: Account = {
        ...nextTarget,
        isActive: true,
        activeSlot: targetSlot,
        activatedAt: now,
        limitHitAt: undefined,
        updatedAt: now,
      };
      accountStore.put(activatedNext);
      const slotLabel = targetSlot === "api" ? "Jammify API" : "Jammify App";
      eventStore.put(
        makeEvent(
          updatedHit,
          "limit_hit",
          params.limitHitAt,
          `${slotLabel} rotated to ${activatedNext.email}${params.note ? ` · ${params.note}` : ""}`
        )
      );
      eventStore.put(makeEvent(activatedNext, "activated", now, slotLabel));
    } else {
      eventStore.put(
        makeEvent(updatedHit, "limit_hit", params.limitHitAt, params.note)
      );
    }

    await txDone(tx);
  } finally {
    db.close();
  }
}

export async function clearCooldown(accountId: string): Promise<void> {
  const now = Date.now();
  const db = await openDatabase();
  try {
    const tx = db.transaction([STORE_ACCOUNTS, STORE_EVENTS], "readwrite");
    const accountStore = tx.objectStore(STORE_ACCOUNTS);
    const eventStore = tx.objectStore(STORE_EVENTS);
    const existing = await reqPromise<Account | undefined>(
      accountStore.get(accountId)
    );
    if (!existing) throw new Error("Account not found.");

    const updated: Account = {
      ...existing,
      limitHitAt: undefined,
      updatedAt: now,
    };
    accountStore.put(updated);
    eventStore.put(makeEvent(updated, "reset_cleared", now));
    await txDone(tx);
  } finally {
    db.close();
  }
}

export async function clearAllEvents(): Promise<void> {
  const db = await openDatabase();
  try {
    const tx = db.transaction(STORE_EVENTS, "readwrite");
    tx.objectStore(STORE_EVENTS).clear();
    await txDone(tx);
  } finally {
    db.close();
  }
}

export async function exportBackup(): Promise<BackupPayload> {
  const [accounts, events] = await Promise.all([
    getAllAccounts(),
    getAllEvents(),
  ]);
  return {
    version: 1,
    exportedAt: Date.now(),
    app: "shift-jammify",
    accounts,
    events,
  };
}

export function validateBackupPayload(raw: unknown): BackupPayload {
  if (!raw || typeof raw !== "object") {
    throw new Error("Invalid backup file: expected a JSON object.");
  }
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.accounts)) {
    throw new Error("Invalid backup file: missing accounts array.");
  }
  const accounts: Account[] = obj.accounts.map((item, idx) => {
    if (!item || typeof item !== "object") {
      throw new Error(`Invalid account entry at index ${idx}.`);
    }
    const a = item as Record<string, unknown>;
    if (typeof a.id !== "string" || typeof a.email !== "string") {
      throw new Error(`Account at index ${idx} is missing id or email.`);
    }
    return {
      id: a.id,
      email: a.email,
      label: typeof a.label === "string" ? a.label : undefined,
      isActive: Boolean(a.isActive),
      activeSlot:
        a.activeSlot === "app" || a.activeSlot === "api"
          ? a.activeSlot
          : undefined,
      isProtected: Boolean(a.isProtected),
      activatedAt:
        typeof a.activatedAt === "number" ? a.activatedAt : undefined,
      limitHitAt: typeof a.limitHitAt === "number" ? a.limitHitAt : undefined,
      createdAt: typeof a.createdAt === "number" ? a.createdAt : Date.now(),
      updatedAt: typeof a.updatedAt === "number" ? a.updatedAt : Date.now(),
    };
  });

  const events: RotationEvent[] = Array.isArray(obj.events)
    ? obj.events.filter(
        (e): e is RotationEvent =>
          Boolean(e) &&
          typeof e === "object" &&
          typeof (e as RotationEvent).id === "string" &&
          typeof (e as RotationEvent).email === "string"
      )
    : [];

  return {
    version: 1,
    exportedAt:
      typeof obj.exportedAt === "number" ? obj.exportedAt : Date.now(),
    app: "shift-jammify",
    accounts,
    events,
  };
}

export async function importBackup(
  payload: BackupPayload,
  mode: "replace" | "merge"
): Promise<void> {
  const db = await openDatabase();
  try {
    const tx = db.transaction([STORE_ACCOUNTS, STORE_EVENTS], "readwrite");
    const accountStore = tx.objectStore(STORE_ACCOUNTS);
    const eventStore = tx.objectStore(STORE_EVENTS);

    if (mode === "replace") {
      accountStore.clear();
      eventStore.clear();
      for (const acc of payload.accounts) {
        accountStore.put(acc);
      }
      for (const ev of payload.events) {
        eventStore.put(ev);
      }
    } else {
      const existingAccounts = await reqPromise<Account[]>(
        accountStore.getAll()
      );
      const hasActive = existingAccounts.some((a) => a.isActive);
      const byEmail = new Map(
        existingAccounts.map((a) => [a.email.toLowerCase(), a])
      );

      for (const incoming of payload.accounts) {
        const match = byEmail.get(incoming.email.toLowerCase());
        if (match) {
          accountStore.put({
            ...incoming,
            id: match.id,
            isActive: hasActive ? match.isActive : incoming.isActive,
          });
        } else {
          accountStore.put({
            ...incoming,
            isActive: hasActive ? false : incoming.isActive,
          });
        }
      }
      for (const ev of payload.events) {
        eventStore.put(ev);
      }
    }

    await txDone(tx);
  } finally {
    db.close();
  }
}
