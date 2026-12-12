export type AccountStatus = "active" | "cooling" | "ready" | "protected";
export type ServiceSlot = "app" | "api";

export interface Account {
  id: string;
  email: string;
  label?: string;
  /** True when this account is currently live for Jammify */
  isActive: boolean;
  /** Which Jammify deployment this active account is serving ("app" = 7d, "api" = 14d) */
  activeSlot?: ServiceSlot;
  /** True when excluded from Jammify rotation (e.g. main account / critical APIs) */
  isProtected?: boolean;
  /** Epoch ms when this account was set active */
  activatedAt?: number;
  /** Epoch ms when the 30-day limit was hit (null/undefined if never hit or manually cleared) */
  limitHitAt?: number;
  /** Epoch ms when the account was created */
  createdAt: number;
  /** Epoch ms of last update */
  updatedAt: number;
}

export type RotationEventType =
  | "limit_hit"
  | "activated"
  | "reset_cleared"
  | "added"
  | "protected"
  | "unprotected";

export interface RotationEvent {
  id: string;
  accountId: string;
  email: string;
  type: RotationEventType;
  /** Effective timestamp of the event (e.g. backdated limitHitAt) */
  timestamp: number;
  /** When the user logged this event */
  loggedAt: number;
  note?: string;
}

export interface BackupPayload {
  version: 1;
  exportedAt: number;
  app: "shift-jammify";
  accounts: Account[];
  events: RotationEvent[];
}
