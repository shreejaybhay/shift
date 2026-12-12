import type { Account, AccountStatus, ServiceSlot } from "@/types/rotation";

export const ROLLING_WINDOW_DAYS = 30;
export const ROLLING_WINDOW_MS = ROLLING_WINDOW_DAYS * 24 * 60 * 60 * 1000;
export const ROTATION_CADENCE_DAYS = 6;
export const APP_CADENCE_DAYS = 7;
export const API_CADENCE_DAYS = 14;

export function getCadenceDays(slot?: ServiceSlot | null): number {
  return slot === "api" ? API_CADENCE_DAYS : APP_CADENCE_DAYS;
}

export interface ComputedAccountState {
  account: Account;
  status: AccountStatus;
  /** Active slot if currently live ("app" | "api"), otherwise null */
  activeSlot: ServiceSlot | null;
  /** Epoch ms when the 30-day window finishes (if limitHitAt is set) */
  resetAt: number | null;
  /** Milliseconds remaining until reset (0 if ready) */
  remainingMs: number;
  /** Percentage of the 30-day cooldown elapsed (0..100) */
  cooldownProgress: number;
  /** Milliseconds since last reset (or creation if never hit) for Ready sorting */
  restedMs: number;
  /** Milliseconds currently live if active */
  activeDurationMs: number;
}

export function getResetTimestamp(limitHitAt: number): number {
  return limitHitAt + ROLLING_WINDOW_MS;
}

export function computeAccountState(
  account: Account,
  now: number = Date.now()
): ComputedAccountState {
  const resetAt =
    typeof account.limitHitAt === "number"
      ? getResetTimestamp(account.limitHitAt)
      : null;

  const activeDurationMs =
    account.isActive && typeof account.activatedAt === "number"
      ? Math.max(0, now - account.activatedAt)
      : 0;

  if (account.isProtected && !account.isActive) {
    return {
      account,
      status: "protected",
      activeSlot: null,
      resetAt,
      remainingMs: 0,
      cooldownProgress: 100,
      restedMs: 0,
      activeDurationMs: 0,
    };
  }

  if (account.isActive) {
    return {
      account,
      status: "active",
      activeSlot: account.activeSlot ?? "app",
      resetAt,
      remainingMs: resetAt ? Math.max(0, resetAt - now) : 0,
      cooldownProgress: 100,
      restedMs: 0,
      activeDurationMs,
    };
  }

  if (resetAt !== null && now < resetAt) {
    const remainingMs = resetAt - now;
    const elapsedMs = Math.max(0, now - (account.limitHitAt ?? now));
    const cooldownProgress = Math.min(
      100,
      Math.max(0, (elapsedMs / ROLLING_WINDOW_MS) * 100)
    );
    return {
      account,
      status: "cooling",
      activeSlot: null,
      resetAt,
      remainingMs,
      cooldownProgress,
      restedMs: 0,
      activeDurationMs: 0,
    };
  }

  // Ready: either never hit, or resetAt <= now.
  // Longest rested = largest time since resetAt (or createdAt if never hit, prioritizing longest untouched/rested).
  const restedSince = resetAt !== null ? resetAt : account.createdAt;
  const restedMs = Math.max(0, now - restedSince);

  return {
    account,
    status: "ready",
    activeSlot: null,
    resetAt,
    remainingMs: 0,
    cooldownProgress: 100,
    restedMs,
    activeDurationMs: 0,
  };
}

/**
 * Ready accounts ordered by longest rested first.
 * Tie-breaker: accounts that have never been hit or have older createdAt come first.
 */
export function sortReadyAccounts(items: ComputedAccountState[]): ComputedAccountState[] {
  return [...items].sort((a, b) => {
    if (b.restedMs !== a.restedMs) {
      return b.restedMs - a.restedMs;
    }
    return a.account.createdAt - b.account.createdAt;
  });
}

/**
 * Cooling down accounts ordered by soonest to reset first.
 */
export function sortCoolingAccounts(items: ComputedAccountState[]): ComputedAccountState[] {
  return [...items].sort((a, b) => a.remainingMs - b.remainingMs);
}

export function formatRemaining(ms: number): string {
  if (ms <= 0) return "0m";
  const totalMinutes = Math.floor(ms / (60 * 1000));
  const totalHours = Math.floor(totalMinutes / 60);
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  const minutes = totalMinutes % 60;

  if (days > 0) {
    return `${days}d ${hours}h`;
  }
  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }
  return `${Math.max(1, minutes)}m`;
}

export function formatRested(ms: number, hasPriorHit: boolean): string {
  if (!hasPriorHit) {
    return "Fresh · Never used";
  }
  const days = Math.floor(ms / (24 * 60 * 60 * 1000));
  const hours = Math.floor((ms % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000));
  if (days > 0) {
    return `Rested ${days}d ${hours}h`;
  }
  if (hours > 0) {
    return `Rested ${hours}h`;
  }
  return "Just reset";
}

export function formatActiveDuration(ms: number): string {
  const days = Math.floor(ms / (24 * 60 * 60 * 1000));
  const hours = Math.floor((ms % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000));
  if (days > 0) {
    return `${days}d ${hours}h`;
  }
  if (hours > 0) {
    return `${hours}h`;
  }
  const mins = Math.max(1, Math.floor(ms / (60 * 1000)));
  return `${mins}m`;
}

export function formatResetDateTime(timestamp: number): string {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(timestamp));
}

export function formatShortDate(timestamp: number): string {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(timestamp));
}

export function formatMonthDay(timestamp: number): string {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
  }).format(new Date(timestamp));
}

export function getActiveDayNumber(activeDurationMs: number): number {
  return Math.max(1, Math.floor(activeDurationMs / (24 * 60 * 60 * 1000)) + 1);
}

export function toDatetimeLocalValue(timestamp: number): string {
  const d = new Date(timestamp);
  const pad = (n: number) => String(n).padStart(2, "0");
  const yyyy = d.getFullYear();
  const mm = pad(d.getMonth() + 1);
  const dd = pad(d.getDate());
  const hh = pad(d.getHours());
  const min = pad(d.getMinutes());
  return `${yyyy}-${mm}-${dd}T${hh}:${min}`;
}
