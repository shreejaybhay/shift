"use client";

import * as React from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Account, BackupPayload, ServiceSlot } from "@/types/rotation";
import {
  type ComputedAccountState,
  formatRemaining,
  formatResetDateTime,
  getActiveDayNumber,
  getCadenceDays,
  getResetTimestamp,
  ROLLING_WINDOW_MS,
  toDatetimeLocalValue,
} from "@/lib/countdown";

const DAY_MS = 24 * 60 * 60 * 1000;

/* -------------------------------------------------------------------------- */
/* Add / Edit Account Dialog                                                  */
/* -------------------------------------------------------------------------- */

interface AccountFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingAccount: Account | null;
  onSubmit: (data: {
    email: string;
    label?: string;
    initialState: "ready" | "active" | "cooling" | "protected";
    activeSlot?: ServiceSlot;
    limitHitAt?: number;
    activatedAt?: number;
    isProtected?: boolean;
  }) => Promise<void>;
}

export function AccountFormDialog({
  open,
  onOpenChange,
  editingAccount,
  onSubmit,
}: AccountFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {open && (
          <AccountFormBody
            key={editingAccount?.id ?? "new"}
            editingAccount={editingAccount}
            onClose={() => onOpenChange(false)}
            onSubmit={onSubmit}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function AccountFormBody({
  editingAccount,
  onClose,
  onSubmit,
}: {
  editingAccount: Account | null;
  onClose: () => void;
  onSubmit: AccountFormDialogProps["onSubmit"];
}) {
  const [openedAt] = React.useState(() => Date.now());
  const [email, setEmail] = React.useState(editingAccount?.email ?? "");
  const [label, setLabel] = React.useState(editingAccount?.label ?? "");
  const [initialState, setInitialState] = React.useState<
    "ready" | "active" | "cooling" | "protected"
  >("ready");
  const [activeSlot, setActiveSlot] = React.useState<ServiceSlot>(
    editingAccount?.activeSlot ?? "app"
  );
  const [isProtected, setIsProtected] = React.useState(
    Boolean(editingAccount?.isProtected)
  );
  const [hitDateValue, setHitDateValue] = React.useState(() =>
    toDatetimeLocalValue(openedAt)
  );
  const [activatedDateValue, setActivatedDateValue] = React.useState(() =>
    toDatetimeLocalValue(editingAccount?.activatedAt ?? openedAt)
  );
  const [selectedPreset, setSelectedPreset] = React.useState<number | null>(0);
  const [selectedActivePreset, setSelectedActivePreset] = React.useState<
    number | null
  >(editingAccount?.activatedAt ? null : 0);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  const parsedHitMs = React.useMemo(() => {
    const ms = new Date(hitDateValue).getTime();
    return Number.isNaN(ms) ? openedAt : ms;
  }, [hitDateValue, openedAt]);

  const parsedActivatedMs = React.useMemo(() => {
    const ms = new Date(activatedDateValue).getTime();
    return Number.isNaN(ms) ? openedAt : ms;
  }, [activatedDateValue, openedAt]);

  const showActiveDateControls =
    (editingAccount && editingAccount.isActive && !isProtected) ||
    (!editingAccount && initialState === "active");

  const previewCycleDay = getActiveDayNumber(
    Math.max(0, openedAt - parsedActivatedMs)
  );
  const previewCycleTotal = getCadenceDays(activeSlot);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed || !trimmed.includes("@")) {
      setError("Enter a valid email address");
      return;
    }
    if (!editingAccount && initialState === "cooling" && parsedHitMs > Date.now()) {
      setError("Limit hit time cannot be in the future");
      return;
    }
    if (showActiveDateControls && parsedActivatedMs > Date.now() + 60_000) {
      setError("Activation time cannot be in the future");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSubmit({
        email: trimmed,
        label: label.trim() || undefined,
        initialState,
        activeSlot: showActiveDateControls ? activeSlot : undefined,
        limitHitAt: initialState === "cooling" ? parsedHitMs : undefined,
        activatedAt: showActiveDateControls ? parsedActivatedMs : undefined,
        isProtected: editingAccount ? isProtected : initialState === "protected",
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save account");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="grid gap-5">
      <DialogHeader>
        <DialogTitle>
          {editingAccount ? "Edit Vercel account" : "Add Vercel account"}
        </DialogTitle>
        <DialogDescription>
          {editingAccount
            ? "Update the email address or label for this account"
            : "Add a Vercel email account for Jammify"}
        </DialogDescription>
      </DialogHeader>

      <div className="grid gap-5">
        <div className="grid gap-2.5">
          <Label htmlFor="acc-email">Email address</Label>
          <Input
            id="acc-email"
            type="email"
            placeholder="deploy-01@gmail.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="h-9 font-mono text-sm"
            autoFocus
            required
          />
        </div>

        <div className="grid gap-2.5">
          <Label htmlFor="acc-label">
            Label <span className="text-muted-foreground font-normal">(optional)</span>
          </Label>
          <Input
            id="acc-label"
            placeholder="Account No 01"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            className="h-9"
          />
        </div>

        {!editingAccount ? (
          <div className="grid gap-2.5">
            <Label>Current status</Label>
            <div className="grid grid-cols-4 gap-1 rounded-lg bg-muted p-1">
              {(
                [
                  { id: "ready", title: "Ready" },
                  { id: "active", title: "Active" },
                  { id: "cooling", title: "Cooling" },
                  { id: "protected", title: "Protected" },
                ] as const
              ).map((opt) => {
                const selected = initialState === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setInitialState(opt.id)}
                    className={`h-8 rounded-md text-xs font-medium transition-colors ${
                      selected
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {opt.title}
                  </button>
                );
              })}
            </div>

            {initialState === "protected" && (
              <p className="text-xs text-muted-foreground">
                Kept in your list for reference and excluded from Jammify rotation
              </p>
            )}

            {initialState === "cooling" && (
              <div className="grid gap-2.5 rounded-lg border bg-muted/30 p-3">
                <div className="grid grid-cols-5 gap-1">
                  {[
                    { label: "Today", daysAgo: 0 },
                    { label: "1d ago", daysAgo: 1 },
                    { label: "3d ago", daysAgo: 3 },
                    { label: "7d ago", daysAgo: 7 },
                    { label: "14d ago", daysAgo: 14 },
                  ].map((preset) => {
                    const active = selectedPreset === preset.daysAgo;
                    return (
                      <button
                        key={preset.daysAgo}
                        type="button"
                        onClick={() => {
                          setSelectedPreset(preset.daysAgo);
                          setHitDateValue(
                            toDatetimeLocalValue(
                              openedAt - preset.daysAgo * DAY_MS
                            )
                          );
                        }}
                        className={`h-7 rounded-md border text-xs font-medium transition-colors ${
                          active
                            ? "border-border bg-background text-foreground"
                            : "border-transparent bg-transparent text-muted-foreground hover:bg-muted hover:text-foreground"
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
                <div className="grid gap-2.5">
                  <Label htmlFor="acc-hit-date" className="text-xs text-muted-foreground">
                    Limit hit date
                  </Label>
                  <Input
                    id="acc-hit-date"
                    type="datetime-local"
                    value={hitDateValue}
                    max={toDatetimeLocalValue(openedAt)}
                    onChange={(e) => {
                      setSelectedPreset(null);
                      setHitDateValue(e.target.value);
                    }}
                    className="h-9 font-mono text-xs"
                  />
                </div>
                <p className="font-mono text-xs tabular-nums text-muted-foreground">
                  Resets {formatResetDateTime(getResetTimestamp(parsedHitMs))}
                </p>
              </div>
            )}
          </div>
        ) : (
          <label className="flex cursor-pointer items-start gap-3 rounded-lg border bg-muted/30 p-3">
            <input
              type="checkbox"
              checked={isProtected}
              onChange={(e) => setIsProtected(e.target.checked)}
              className="mt-0.5 size-4 rounded border-input accent-primary"
            />
            <span className="grid gap-0.5">
              <span className="text-xs font-medium text-foreground">
                Protect from Jammify rotation
              </span>
              <span className="text-xs text-muted-foreground">
                Exclude from Ready queue and Next up suggestions (for main or critical API accounts)
              </span>
            </span>
          </label>
        )}

        {showActiveDateControls && (
          <div className="grid gap-3 rounded-lg border bg-muted/30 p-3">
            <div className="grid gap-2">
              <Label className="text-xs text-muted-foreground">
                Deployment slot
              </Label>
              <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
                {(
                  [
                    { id: "app", label: "Jammify App (~7d avg)" },
                    { id: "api", label: "Jammify API (~14d avg)" },
                  ] as const
                ).map((slotOpt) => {
                  const selected = activeSlot === slotOpt.id;
                  return (
                    <button
                      key={slotOpt.id}
                      type="button"
                      onClick={() => setActiveSlot(slotOpt.id)}
                      className={`h-7 rounded-md text-xs font-medium transition-colors ${
                        selected
                          ? "bg-background text-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {slotOpt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="acc-activated-date" className="text-xs text-muted-foreground">
                Activated date
              </Label>
              <span className="font-mono text-xs font-medium tabular-nums text-foreground">
                Day {previewCycleDay} (~{previewCycleTotal}d avg)
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1">
              {[
                { label: "Today", daysAgo: 0 },
                { label: "1d ago", daysAgo: 1 },
                { label: "3d ago", daysAgo: 3 },
                { label: "7d ago", daysAgo: 7 },
                { label: "12d ago", daysAgo: 12 },
              ].map((preset) => {
                const active = selectedActivePreset === preset.daysAgo;
                return (
                  <button
                    key={preset.daysAgo}
                    type="button"
                    onClick={() => {
                      setSelectedActivePreset(preset.daysAgo);
                      setActivatedDateValue(
                        toDatetimeLocalValue(openedAt - preset.daysAgo * DAY_MS)
                      );
                    }}
                    className={`h-7 rounded-md border text-xs font-medium transition-colors ${
                      active
                        ? "border-border bg-background text-foreground"
                        : "border-transparent bg-transparent text-muted-foreground hover:bg-muted hover:text-foreground"
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
            <Input
              id="acc-activated-date"
              type="datetime-local"
              value={activatedDateValue}
              max={toDatetimeLocalValue(openedAt)}
              onChange={(e) => {
                setSelectedActivePreset(null);
                setActivatedDateValue(e.target.value);
              }}
              className="h-9 font-mono text-xs"
            />
          </div>
        )}

        {error && (
          <p className="text-xs font-medium text-destructive">{error}</p>
        )}
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={saving}>
          {saving
            ? "Saving"
            : editingAccount
              ? "Save changes"
              : "Add account"}
        </Button>
      </DialogFooter>
    </form>
  );
}

/* -------------------------------------------------------------------------- */
/* Mark Limit Hit & Rotate Dialog                                             */
/* -------------------------------------------------------------------------- */

interface LimitHitDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  account: Account | null;
  readyAlternatives: ComputedAccountState[];
  onConfirm: (params: {
    accountId: string;
    limitHitAt: number;
    nextActiveAccountId: string | null;
    note?: string;
  }) => Promise<void>;
}

export function LimitHitDialog({
  open,
  onOpenChange,
  account,
  readyAlternatives,
  onConfirm,
}: LimitHitDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {open && account && (
          <LimitHitFormBody
            key={account.id}
            account={account}
            readyAlternatives={readyAlternatives}
            onClose={() => onOpenChange(false)}
            onConfirm={onConfirm}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function LimitHitFormBody({
  account,
  readyAlternatives,
  onClose,
  onConfirm,
}: {
  account: Account;
  readyAlternatives: ComputedAccountState[];
  onClose: () => void;
  onConfirm: LimitHitDialogProps["onConfirm"];
}) {
  const [openedAt] = React.useState(() => Date.now());
  const [hitDateValue, setHitDateValue] = React.useState(() =>
    toDatetimeLocalValue(account.limitHitAt ?? openedAt)
  );
  const [selectedPreset, setSelectedPreset] = React.useState<number | null>(
    account.limitHitAt ? null : 0
  );
  const [nextAccountId, setNextAccountId] = React.useState<string>(() =>
    account.isActive && readyAlternatives.length > 0
      ? readyAlternatives[0].account.id
      : ""
  );
  const [note, setNote] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  const parsedHitMs = React.useMemo(() => {
    const ms = new Date(hitDateValue).getTime();
    return Number.isNaN(ms) ? openedAt : ms;
  }, [hitDateValue, openedAt]);

  const resetAt = getResetTimestamp(parsedHitMs);
  const remainingMs = Math.max(0, resetAt - openedAt);
  const isAlreadyExpired = remainingMs === 0;
  const isEditingCooldown = Boolean(account.limitHitAt) && !account.isActive;

  const setDaysAgo = (days: number) => {
    setSelectedPreset(days);
    setHitDateValue(toDatetimeLocalValue(openedAt - days * DAY_MS));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (parsedHitMs > Date.now() + 60_000) {
      setError("Limit hit time cannot be in the future");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onConfirm({
        accountId: account.id,
        limitHitAt: parsedHitMs,
        nextActiveAccountId: nextAccountId || null,
        note: note.trim() || undefined,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update timer");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="grid gap-5">
      <DialogHeader>
        <DialogTitle>
          {isEditingCooldown ? "Adjust limit date" : "Log limit hit"}
        </DialogTitle>
        <DialogDescription className="font-mono text-xs text-muted-foreground">
          {account.email}
        </DialogDescription>
      </DialogHeader>

      <div className="grid gap-5">
        <div className="grid gap-2.5">
          <Label>When did the limit hit?</Label>
          <div className="grid grid-cols-5 gap-1 rounded-lg bg-muted p-1">
            {[
              { label: "Now", days: 0 },
              { label: "1d ago", days: 1 },
              { label: "2d ago", days: 2 },
              { label: "3d ago", days: 3 },
              { label: "5d ago", days: 5 },
            ].map((preset) => {
              const active = selectedPreset === preset.days;
              return (
                <button
                  key={preset.days}
                  type="button"
                  onClick={() => setDaysAgo(preset.days)}
                  className={`h-7 rounded-md text-xs font-medium transition-colors ${
                    active
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
          <Input
            type="datetime-local"
            value={hitDateValue}
            max={toDatetimeLocalValue(openedAt)}
            onChange={(e) => {
              setSelectedPreset(null);
              setHitDateValue(e.target.value);
            }}
            className="h-9 font-mono text-xs"
          />
        </div>

        <div className="rounded-lg border bg-muted/30 px-3.5 py-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">Countdown</span>
            <span className="font-mono font-medium tabular-nums text-foreground">
              {isAlreadyExpired
                ? "0m (Already reset)"
                : `${formatRemaining(remainingMs)} left`}
            </span>
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-2">
            <span className="text-muted-foreground">Exact reset</span>
            <span className="font-mono tabular-nums text-foreground">
              {formatResetDateTime(resetAt)}
            </span>
          </div>
          {parsedHitMs < openedAt - ROLLING_WINDOW_MS && (
            <p className="mt-2 text-muted-foreground">
              More than 30 days ago — this account returns to Ready immediately
            </p>
          )}
        </div>

        {account.isActive && readyAlternatives.length > 0 && (
          <div className="grid gap-2.5">
            <Label htmlFor="next-active-select">
              Switch{" "}
              {account.activeSlot === "api" ? "Jammify API" : "Jammify App"} to
            </Label>
            <select
              id="next-active-select"
              value={nextAccountId}
              onChange={(e) => setNextAccountId(e.target.value)}
              className="h-9 w-full rounded-md border border-input bg-background px-2.5 font-mono text-xs text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {readyAlternatives.map((item, idx) => (
                <option key={item.account.id} value={item.account.id}>
                  {item.account.email}
                  {item.account.label ? ` (${item.account.label})` : ""}
                  {idx === 0 ? " — Next ready" : ""}
                </option>
              ))}
              <option value="">None — leave inactive</option>
            </select>
          </div>
        )}

        <div className="grid gap-2.5">
          <Label htmlFor="hit-note">
            Note <span className="text-muted-foreground font-normal">(optional)</span>
          </Label>
          <Input
            id="hit-note"
            placeholder="Bandwidth limit on Jammify"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="h-9"
          />
        </div>

        {error && (
          <p className="text-xs font-medium text-destructive">{error}</p>
        )}
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={saving}>
          {saving
            ? "Saving"
            : nextAccountId
              ? "Log hit & rotate"
              : isEditingCooldown
                ? "Update timer"
                : "Start 30d countdown"}
        </Button>
      </DialogFooter>
    </form>
  );
}

/* -------------------------------------------------------------------------- */
/* Delete Account Confirmation                                                */
/* -------------------------------------------------------------------------- */

interface DeleteAccountDialogProps {
  account: Account | null;
  onOpenChange: (open: boolean) => void;
  onConfirm: (id: string) => Promise<void>;
}

export function DeleteAccountDialog({
  account,
  onOpenChange,
  onConfirm,
}: DeleteAccountDialogProps) {
  const [deleting, setDeleting] = React.useState(false);

  const handleConfirm = async () => {
    if (!account) return;
    setDeleting(true);
    try {
      await onConfirm(account.id);
      onOpenChange(false);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AlertDialog open={Boolean(account)} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Remove account?</AlertDialogTitle>
          <AlertDialogDescription>
            This removes{" "}
            <span className="font-mono font-medium text-foreground">
              {account?.email}
            </span>{" "}
            and its active cooldown timer from this device.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            onClick={handleConfirm}
            disabled={deleting}
          >
            {deleting ? "Removing" : "Remove"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/* -------------------------------------------------------------------------- */
/* Import Backup Confirmation                                                 */
/* -------------------------------------------------------------------------- */

interface ImportBackupDialogProps {
  payload: BackupPayload | null;
  onOpenChange: (open: boolean) => void;
  onConfirm: (payload: BackupPayload, mode: "merge" | "replace") => Promise<void>;
}

export function ImportBackupDialog({
  payload,
  onOpenChange,
  onConfirm,
}: ImportBackupDialogProps) {
  const [importing, setImporting] = React.useState(false);

  const runImport = async (mode: "merge" | "replace") => {
    if (!payload) return;
    setImporting(true);
    try {
      await onConfirm(payload, mode);
      onOpenChange(false);
    } finally {
      setImporting(false);
    }
  };

  return (
    <AlertDialog open={Boolean(payload)} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Import backup JSON</AlertDialogTitle>
          <AlertDialogDescription>
            Found{" "}
            <span className="font-mono font-medium text-foreground">
              {payload?.accounts.length ?? 0} accounts
            </span>{" "}
            and{" "}
            <span className="font-mono font-medium text-foreground">
              {payload?.events.length ?? 0} events
            </span>
            . Choose whether to merge with your current timers or replace them.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="sm:justify-between">
          <AlertDialogCancel disabled={importing}>Cancel</AlertDialogCancel>
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Button
              type="button"
              variant="outline"
              disabled={importing}
              onClick={() => runImport("merge")}
            >
              Merge
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={importing}
              onClick={() => runImport("replace")}
            >
              Replace all
            </Button>
          </div>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
