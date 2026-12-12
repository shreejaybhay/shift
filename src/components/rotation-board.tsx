"use client";

import * as React from "react";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import {
  ArrowRightLeft,
  Check,
  Clock,
  Copy,
  Download,
  History,
  Menu,
  Moon,
  MoreHorizontal,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Shield,
  ShieldOff,
  Sun,
  Trash2,
  Upload,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent } from "@/components/ui/sheet";

import {
  AccountFormDialog,
  DeleteAccountDialog,
  ImportBackupDialog,
  LimitHitDialog,
} from "@/components/account-dialogs";
import {
  addAccount,
  clearAllEvents,
  clearCooldown,
  deleteAccount,
  exportBackup,
  getAllAccounts,
  getAllEvents,
  importBackup,
  markLimitHitAndRotate,
  setAccountActive,
  setAccountProtected,
  updateAccountDetails,
  validateBackupPayload,
} from "@/lib/db";
import {
  computeAccountState,
  type ComputedAccountState,
  formatMonthDay,
  formatRemaining,
  formatResetDateTime,
  formatRested,
  formatShortDate,
  getActiveDayNumber,
  getCadenceDays,
  sortCoolingAccounts,
  sortReadyAccounts,
} from "@/lib/countdown";
import type {
  Account,
  BackupPayload,
  RotationEvent,
  ServiceSlot,
} from "@/types/rotation";

type NavSection = "queue" | "timeline" | "log";
type QueueFilter = "all" | "ready" | "cooling" | "protected";

const emptySubscribe = () => () => {};

export function RotationBoard() {
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const [accounts, setAccounts] = React.useState<Account[]>([]);
  const [events, setEvents] = React.useState<RotationEvent[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [now, setNow] = React.useState(0);

  const [navSection, setNavSection] = React.useState<NavSection>("queue");
  const [queueFilter, setQueueFilter] = React.useState<QueueFilter>("all");
  const [search, setSearch] = React.useState("");
  const [copiedId, setCopiedId] = React.useState<string | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = React.useState(false);

  // Dialog states
  const [accountDialogOpen, setAccountDialogOpen] = React.useState(false);
  const [editingAccount, setEditingAccount] = React.useState<Account | null>(null);
  const [limitHitTarget, setLimitHitTarget] = React.useState<Account | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<Account | null>(null);
  const [importPayload, setImportPayload] = React.useState<BackupPayload | null>(null);

  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const searchInputRef = React.useRef<HTMLInputElement>(null);

  const refreshData = React.useCallback(async () => {
    try {
      const [loadedAccounts, loadedEvents] = await Promise.all([
        getAllAccounts(),
        getAllEvents(),
      ]);
      setAccounts(loadedAccounts);
      setEvents(loadedEvents);
      setNow(Date.now());
      setLoadError(null);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : "Could not read IndexedDB."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    Promise.all([getAllAccounts(), getAllEvents()])
      .then(([loadedAccounts, loadedEvents]) => {
        if (!active) return;
        setAccounts(loadedAccounts);
        setEvents(loadedEvents);
        setNow(Date.now());
        setLoadError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setLoadError(
          err instanceof Error ? err.message : "Could not read IndexedDB."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Keep countdowns accurate every 30s and when tab/PWA regains focus
  React.useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 30_000);
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        setNow(Date.now());
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  // Cmd/Ctrl + K quick search shortcut
  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const computed = React.useMemo(() => {
    const states = accounts.map((acc) => computeAccountState(acc, now));
    const activeList = states.filter((s) => s.status === "active");
    const activeApp =
      activeList.find((s) => s.activeSlot === "app") ?? null;
    const activeApi =
      activeList.find((s) => s.activeSlot === "api") ?? null;
    const ready = sortReadyAccounts(states.filter((s) => s.status === "ready"));
    const cooling = sortCoolingAccounts(
      states.filter((s) => s.status === "cooling")
    );
    const protectedList = states.filter((s) => s.status === "protected");
    return { activeApp, activeApi, activeList, ready, cooling, protectedList };
  }, [accounts, now]);

  const query = search.trim().toLowerCase();
  const matchesQuery = React.useCallback(
    (s: ComputedAccountState) =>
      !query ||
      s.account.email.toLowerCase().includes(query) ||
      Boolean(s.account.label?.toLowerCase().includes(query)),
    [query]
  );

  const visibleQueueItems = React.useMemo(() => {
    let list: ComputedAccountState[] = [];
    if (queueFilter === "all") {
      list = [
        ...computed.ready,
        ...computed.cooling,
        ...computed.activeList,
        ...computed.protectedList,
      ];
    } else if (queueFilter === "ready") {
      list = computed.ready;
    } else if (queueFilter === "cooling") {
      list = computed.cooling;
    } else {
      list = computed.protectedList;
    }
    return list.filter(matchesQuery);
  }, [computed, queueFilter, matchesQuery]);

  const filteredCooling = React.useMemo(
    () => computed.cooling.filter(matchesQuery),
    [computed.cooling, matchesQuery]
  );

  const filteredEvents = React.useMemo(
    () =>
      query
        ? events.filter(
            (ev) =>
              ev.email.toLowerCase().includes(query) ||
              Boolean(ev.note?.toLowerCase().includes(query))
          )
        : events,
    [events, query]
  );

  const nextReady = computed.ready[0] ?? null;

  const copyEmail = async (id: string, email: string) => {
    try {
      await navigator.clipboard.writeText(email);
      setCopiedId(id);
      toast.success(`Copied ${email}`);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 1800);
    } catch {
      toast.error("Clipboard access failed");
    }
  };

  const handleSaveAccount = async (data: {
    email: string;
    label?: string;
    initialState: "ready" | "active" | "cooling" | "protected";
    activeSlot?: ServiceSlot;
    limitHitAt?: number;
    activatedAt?: number;
    isProtected?: boolean;
  }) => {
    if (editingAccount) {
      await updateAccountDetails(editingAccount.id, {
        email: data.email,
        label: data.label,
        activatedAt: data.activatedAt,
        activeSlot: data.activeSlot,
        isProtected: data.isProtected,
      });
      toast.success("Account updated");
    } else {
      await addAccount(data);
      toast.success(`Added ${data.email}`);
    }
    await refreshData();
  };

  const handleToggleProtected = async (
    account: Account,
    isProtected: boolean
  ) => {
    await setAccountProtected(account.id, isProtected);
    toast.success(
      isProtected
        ? `${account.email} protected from rotation`
        : `${account.email} allowed in rotation`
    );
    await refreshData();
  };

  const handleSetActive = async (account: Account, slot: ServiceSlot) => {
    await setAccountActive(account.id, slot);
    toast.success(
      `${account.email} set active for ${slot === "api" ? "Jammify API" : "Jammify App"}`
    );
    await refreshData();
  };

  const handleConfirmLimitHit = async (params: {
    accountId: string;
    limitHitAt: number;
    nextActiveAccountId: string | null;
    note?: string;
  }) => {
    await markLimitHitAndRotate(params);
    toast.success(
      params.nextActiveAccountId
        ? "Limit logged and rotated"
        : "Cooldown timer updated"
    );
    await refreshData();
  };

  const handleClearCooldown = async (account: Account) => {
    await clearCooldown(account.id);
    toast.success(`${account.email} marked ready`);
    await refreshData();
  };

  const handleDeleteAccount = async (id: string) => {
    await deleteAccount(id);
    toast.success("Account removed");
    await refreshData();
  };

  const handleExportJson = async () => {
    try {
      const payload = await exportBackup();
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const dateStr = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `shift-jammify-backup-${dateStr}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("Backup exported");
    } catch {
      toast.error("Failed to export backup");
    }
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = validateBackupPayload(JSON.parse(text));
      setImportPayload(parsed);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Invalid JSON backup file"
      );
    }
  };

  const handleConfirmImport = async (
    payload: BackupPayload,
    mode: "merge" | "replace"
  ) => {
    await importBackup(payload, mode);
    toast.success(
      mode === "replace" ? "Backup restored" : "Backup merged"
    );
    await refreshData();
  };

  const handleClearHistory = async () => {
    await clearAllEvents();
    toast.success("Swap log cleared");
    await refreshData();
  };

  const sectionTitle =
    navSection === "queue"
      ? "Rotation queue"
      : navSection === "timeline"
        ? "Cooldown timeline"
        : "Swap log";

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-sidebar text-sidebar-foreground">
      <div>
        {/* Brand */}
        <div className="flex h-16 items-center justify-between border-b border-sidebar-border px-4">
          <div className="flex items-center gap-2.5">
            <span className="size-2 rounded-full bg-primary" />
            <span className="text-base font-medium">Shift</span>
          </div>
          <span className="font-mono text-xs text-muted-foreground">
            Jammify
          </span>
        </div>

        {/* Navigation */}
        <nav className="grid gap-1 p-4" aria-label="Primary navigation">
          <SidebarNavButton
            active={navSection === "queue"}
            icon={<ArrowRightLeft className="size-4" />}
            label="Rotation queue"
            onClick={() => {
              setNavSection("queue");
              setMobileNavOpen(false);
            }}
          />
          <SidebarNavButton
            active={navSection === "timeline"}
            icon={<Clock className="size-4" />}
            label="Cooldown timeline"
            onClick={() => {
              setNavSection("timeline");
              setMobileNavOpen(false);
            }}
          />
          <SidebarNavButton
            active={navSection === "log"}
            icon={<History className="size-4" />}
            label="Swap log"
            onClick={() => {
              setNavSection("log");
              setMobileNavOpen(false);
            }}
          />
        </nav>

        <div className="mx-4 border-t border-sidebar-border" />

        {/* Pool Summary */}
        <div className="px-4 pt-6 pb-4">
          <p className="mb-2 px-2 text-xs font-medium text-muted-foreground">
            Pool summary
          </p>
          <div className="grid gap-1 text-sm">
            <button
              type="button"
              onClick={() => {
                setNavSection("queue");
                setQueueFilter("all");
                setMobileNavOpen(false);
              }}
              className="flex h-8 items-center justify-between rounded-md px-2 text-left transition-colors hover:bg-sidebar-accent"
            >
              <span className="flex items-center gap-2.5">
                <span className="size-2 rounded-full bg-primary" />
                <span>Active</span>
              </span>
              <span className="font-mono text-xs tabular-nums text-muted-foreground">
                {computed.activeList.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setNavSection("queue");
                setQueueFilter("ready");
                setMobileNavOpen(false);
              }}
              className="flex h-8 items-center justify-between rounded-md px-2 text-left transition-colors hover:bg-sidebar-accent"
            >
              <span className="flex items-center gap-2.5">
                <span className="size-2 rounded-full bg-emerald-500" />
                <span>Ready</span>
              </span>
              <span className="font-mono text-xs tabular-nums text-muted-foreground">
                {computed.ready.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setNavSection("queue");
                setQueueFilter("cooling");
                setMobileNavOpen(false);
              }}
              className="flex h-8 items-center justify-between rounded-md px-2 text-left transition-colors hover:bg-sidebar-accent"
            >
              <span className="flex items-center gap-2.5">
                <span className="size-2 rounded-full bg-amber-500" />
                <span>Cooling down</span>
              </span>
              <span className="font-mono text-xs tabular-nums text-muted-foreground">
                {computed.cooling.length}
              </span>
            </button>
            {computed.protectedList.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setNavSection("queue");
                  setQueueFilter("protected");
                  setMobileNavOpen(false);
                }}
                className="flex h-8 items-center justify-between rounded-md px-2 text-left transition-colors hover:bg-sidebar-accent"
              >
                <span className="flex items-center gap-2.5">
                  <span className="size-2 rounded-full bg-muted-foreground/60" />
                  <span>Protected</span>
                </span>
                <span className="font-mono text-xs tabular-nums text-muted-foreground">
                  {computed.protectedList.length}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Utilities */}
      <div className="border-t border-sidebar-border p-4 grid gap-1 text-sm">
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <button
                type="button"
                className="flex h-9 w-full items-center justify-between rounded-md px-2 text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground"
              />
            }
          >
            <span className="flex items-center gap-2.5">
              <Download className="size-4" />
              <span>Backup JSON</span>
            </span>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" side="top" className="w-48">
            <DropdownMenuItem onClick={handleExportJson}>
              <Download className="size-4" />
              Export JSON
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => fileInputRef.current?.click()}>
              <Upload className="size-4" />
              Import JSON
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <button
          type="button"
          onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
          className="flex h-9 w-full items-center justify-between rounded-md px-2 text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground"
        >
          <span className="flex items-center gap-2.5">
            {mounted && resolvedTheme === "dark" ? (
              <Sun className="size-4" />
            ) : (
              <Moon className="size-4" />
            )}
            <span>Appearance</span>
          </span>
          <span className="font-mono text-xs">
            {mounted && resolvedTheme === "dark" ? "Dark" : "Light"}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setMobileNavOpen(false);
            searchInputRef.current?.focus();
          }}
          className="flex h-9 w-full items-center justify-between rounded-md px-2 text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground"
        >
          <span className="flex items-center gap-2.5">
            <Search className="size-4" />
            <span>Search</span>
          </span>
          <kbd className="rounded border border-border px-1.5 py-0.5 font-mono text-xs">
            Ctrl K
          </kbd>
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex h-dvh overflow-hidden bg-background text-foreground">
      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={handleFileSelected}
      />

      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-sidebar-border md:block">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
        <SheetContent side="left" className="w-72 p-0" showCloseButton={false}>
          {sidebarContent}
        </SheetContent>
      </Sheet>

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top Workspace Bar */}
        <header className="flex h-16 shrink-0 items-center justify-between gap-4 border-b px-4 sm:px-8">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden"
              aria-label="Open navigation"
              onClick={() => setMobileNavOpen(true)}
            >
              <Menu className="size-4" />
            </Button>

            <h1 className="shrink-0 text-base font-medium sm:text-lg">
              {sectionTitle}
            </h1>

            <div className="relative hidden max-w-sm flex-1 sm:block">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                ref={searchInputRef}
                placeholder="Filter accounts"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-9 pl-9 text-sm"
              />
            </div>
          </div>

          <Button
            onClick={() => {
              setEditingAccount(null);
              setAccountDialogOpen(true);
            }}
            className="shrink-0 gap-2"
          >
            <Plus className="size-4" />
            <span className="hidden sm:inline">Add account</span>
            <span className="sm:hidden">Add</span>
          </Button>
        </header>

        {/* Scrollable Workspace Body */}
        <main className="flex-1 overflow-y-auto px-4 py-6 pb-24 sm:px-8 sm:py-8 md:pb-10">
          <div className="mx-auto grid w-full max-w-[1400px] gap-6">
            {/* Mobile search */}
            {accounts.length > 0 && (
              <div className="relative sm:hidden">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Filter accounts"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="h-10 pl-9 text-sm"
                />
              </div>
            )}

            {loadError && (
              <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
                {loadError}
              </div>
            )}

            {loading ? (
              <div className="grid gap-4">
                <div className="h-36 rounded-lg border bg-muted/40" />
                <div className="h-12 rounded-lg border bg-muted/40" />
                <div className="h-72 rounded-lg border bg-muted/40" />
              </div>
            ) : accounts.length === 0 ? (
              <div className="mx-auto mt-8 max-w-lg rounded-lg border bg-card p-6 sm:p-8">
                <h2 className="text-lg font-medium">
                  Set up your Jammify rotation queue
                </h2>
                <p className="mt-2 font-serif text-base leading-relaxed text-muted-foreground">
                  Add the Vercel email accounts you rotate every 6 to 7 days.
                  Track which account is live, log limit hits today or
                  backdated, and see which rested account is next.
                </p>
                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <Button
                    onClick={() => {
                      setEditingAccount(null);
                      setAccountDialogOpen(true);
                    }}
                    className="gap-2"
                  >
                    <Plus className="size-4" />
                    Add first account
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => fileInputRef.current?.click()}
                    className="gap-2"
                  >
                    <Upload className="size-4" />
                    Import JSON backup
                  </Button>
                </div>
              </div>
            ) : navSection === "queue" ? (
              <>
                {/* Operational Header: Jammify App (7d) + Jammify API (14d) */}
                <section
                  aria-label="Live Jammify deployments"
                  className="grid gap-4 lg:grid-cols-2"
                >
                  <LiveSlotCard
                    title="Jammify App"
                    slot="app"
                    cadenceDays={7}
                    activeItem={computed.activeApp}
                    nextReady={nextReady}
                    copiedId={copiedId}
                    onCopy={copyEmail}
                    onLogLimitHit={(acc) => setLimitHitTarget(acc)}
                    onEditCycle={(acc) => {
                      setEditingAccount(acc);
                      setAccountDialogOpen(true);
                    }}
                    onAssignNext={(acc) => handleSetActive(acc, "app")}
                  />

                  <LiveSlotCard
                    title="Jammify API"
                    slot="api"
                    cadenceDays={14}
                    activeItem={computed.activeApi}
                    nextReady={nextReady}
                    copiedId={copiedId}
                    onCopy={copyEmail}
                    onLogLimitHit={(acc) => setLimitHitTarget(acc)}
                    onEditCycle={(acc) => {
                      setEditingAccount(acc);
                      setAccountDialogOpen(true);
                    }}
                    onAssignNext={(acc) => handleSetActive(acc, "api")}
                  />
                </section>

                {/* Unified Queue List */}
                <div className="grid gap-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <Tabs
                      value={queueFilter}
                      onValueChange={(v) => setQueueFilter(v as QueueFilter)}
                    >
                      <TabsList className="h-9">
                        <TabsTrigger value="all" className="px-3 text-sm">
                          All ({accounts.length})
                        </TabsTrigger>
                        <TabsTrigger value="ready" className="px-3 text-sm">
                          Ready ({computed.ready.length})
                        </TabsTrigger>
                        <TabsTrigger value="cooling" className="px-3 text-sm">
                          Cooling ({computed.cooling.length})
                        </TabsTrigger>
                        {computed.protectedList.length > 0 && (
                          <TabsTrigger value="protected" className="px-3 text-sm">
                            Protected ({computed.protectedList.length})
                          </TabsTrigger>
                        )}
                      </TabsList>
                    </Tabs>

                    <span className="font-mono text-xs text-muted-foreground">
                      30-day rolling window
                    </span>
                  </div>

                  {visibleQueueItems.length === 0 ? (
                    <div className="rounded-lg border border-dashed px-4 py-12 text-center text-sm text-muted-foreground">
                      {query
                        ? "No accounts match your filter"
                        : "No accounts in this view"}
                    </div>
                  ) : (
                    <div className="overflow-hidden rounded-lg border bg-card">
                      {/* Table Column Header (desktop) */}
                      <div className="hidden border-b bg-muted/40 px-5 py-2.5 text-xs font-medium text-muted-foreground md:grid md:grid-cols-[minmax(0,1.6fr)_7rem_minmax(0,1.2fr)_7.5rem_11rem] md:items-center md:gap-4">
                        <span>Account</span>
                        <span>Status</span>
                        <span>30-day window</span>
                        <span>Date</span>
                        <span className="text-right">Actions</span>
                      </div>

                      <div className="divide-y divide-border">
                        {visibleQueueItems.map((item) => (
                          <AccountQueueRow
                            key={item.account.id}
                            item={item}
                            isCopied={copiedId === item.account.id}
                            onCopy={() =>
                              copyEmail(item.account.id, item.account.email)
                            }
                            onSetActive={(slot) =>
                              handleSetActive(item.account, slot)
                            }
                            onMarkLimitHit={() =>
                              setLimitHitTarget(item.account)
                            }
                            onClearCooldown={() =>
                              handleClearCooldown(item.account)
                            }
                            onEdit={() => {
                              setEditingAccount(item.account);
                              setAccountDialogOpen(true);
                            }}
                            onToggleProtected={(nextProtected) =>
                              handleToggleProtected(item.account, nextProtected)
                            }
                            onDelete={() => setDeleteTarget(item.account)}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </>
            ) : navSection === "timeline" ? (
              /* Cooldown Timeline View */
              <div className="grid gap-4">
                <div className="flex items-center justify-between">
                  <p className="text-sm text-muted-foreground">
                    30-day rolling cooldowns ordered by soonest reset
                  </p>
                  <span className="font-mono text-xs tabular-nums text-muted-foreground">
                    {filteredCooling.length} cooling
                  </span>
                </div>

                {filteredCooling.length === 0 ? (
                  <div className="rounded-lg border border-dashed px-4 py-12 text-center text-sm text-muted-foreground">
                    {query
                      ? "No cooling accounts match your filter"
                      : "All accounts are ready or active"}
                  </div>
                ) : (
                  <div className="divide-y divide-border rounded-lg border bg-card">
                    {filteredCooling.map((item) => (
                      <div
                        key={item.account.id}
                        className="flex flex-col gap-4 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 flex-1 grid gap-1">
                          <div className="flex items-center gap-2.5">
                            <span className="size-2 shrink-0 rounded-full bg-amber-500" />
                            <span className="truncate text-sm font-medium">
                              {item.account.label || item.account.email}
                            </span>
                          </div>
                          <p className="truncate pl-4 font-mono text-xs text-muted-foreground">
                            {item.account.email}
                          </p>
                        </div>

                        <div className="grid gap-1.5 sm:w-72">
                          <div className="flex items-center justify-between font-mono text-xs tabular-nums">
                            <span className="font-medium text-foreground">
                              {formatRemaining(item.remainingMs)} left
                            </span>
                            <span className="text-muted-foreground">
                              {item.resetAt
                                ? formatResetDateTime(item.resetAt)
                                : "—"}
                            </span>
                          </div>
                          <Progress
                            value={item.cooldownProgress}
                            className="[&_[data-slot=progress-track]]:h-2 [&_[data-slot=progress-indicator]]:bg-amber-500"
                          />
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setLimitHitTarget(item.account)}
                          >
                            Adjust date
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleClearCooldown(item.account)}
                          >
                            Mark ready
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              /* Swap Log View */
              <div className="grid gap-4">
                <div className="flex items-center justify-between">
                  <p className="text-sm text-muted-foreground">
                    Local history of rotations, activations, and limit hits
                  </p>
                  {events.length > 0 && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleClearHistory}
                    >
                      Clear log
                    </Button>
                  )}
                </div>

                {filteredEvents.length === 0 ? (
                  <div className="rounded-lg border border-dashed px-4 py-12 text-center text-sm text-muted-foreground">
                    No swap events logged yet
                  </div>
                ) : (
                  <div className="divide-y divide-border rounded-lg border bg-card">
                    {filteredEvents.slice(0, 100).map((ev) => (
                      <div
                        key={ev.id}
                        className="flex flex-col gap-1.5 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <EventLabel type={ev.type} />
                            <span className="truncate font-mono text-sm">
                              {ev.email}
                            </span>
                          </div>
                          {ev.note && (
                            <p className="mt-1 text-xs text-muted-foreground">
                              {ev.note}
                            </p>
                          )}
                        </div>
                        <span className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground">
                          {formatShortDate(ev.timestamp)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </main>

        {/* Mobile Bottom Navigation */}
        <nav
          aria-label="Mobile navigation"
          className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t bg-background/95 backdrop-blur-sm pb-[env(safe-area-inset-bottom)] md:hidden"
        >
          <MobileTabButton
            active={navSection === "queue"}
            icon={<ArrowRightLeft className="size-4" />}
            label="Queue"
            onClick={() => setNavSection("queue")}
          />
          <MobileTabButton
            active={navSection === "timeline"}
            icon={<Clock className="size-4" />}
            label="Timeline"
            onClick={() => setNavSection("timeline")}
          />
          <MobileTabButton
            active={navSection === "log"}
            icon={<History className="size-4" />}
            label="Log"
            onClick={() => setNavSection("log")}
          />
          <MobileTabButton
            active={mobileNavOpen}
            icon={<Menu className="size-4" />}
            label="Menu"
            onClick={() => setMobileNavOpen(true)}
          />
        </nav>
      </div>

      {/* Dialogs */}
      <AccountFormDialog
        open={accountDialogOpen}
        onOpenChange={(open) => {
          setAccountDialogOpen(open);
          if (!open) setEditingAccount(null);
        }}
        editingAccount={editingAccount}
        onSubmit={handleSaveAccount}
      />

      <LimitHitDialog
        open={Boolean(limitHitTarget)}
        onOpenChange={(open) => {
          if (!open) setLimitHitTarget(null);
        }}
        account={limitHitTarget}
        readyAlternatives={computed.ready}
        onConfirm={handleConfirmLimitHit}
      />

      <DeleteAccountDialog
        account={deleteTarget}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        onConfirm={handleDeleteAccount}
      />

      <ImportBackupDialog
        payload={importPayload}
        onOpenChange={(open) => {
          if (!open) setImportPayload(null);
        }}
        onConfirm={handleConfirmImport}
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Subcomponents                                                              */
/* -------------------------------------------------------------------------- */

function LiveSlotCard({
  title,
  slot,
  cadenceDays,
  activeItem,
  nextReady,
  copiedId,
  onCopy,
  onLogLimitHit,
  onEditCycle,
  onAssignNext,
}: {
  title: string;
  slot: ServiceSlot;
  cadenceDays: number;
  activeItem: ComputedAccountState | null;
  nextReady: ComputedAccountState | null;
  copiedId: string | null;
  onCopy: (id: string, email: string) => void;
  onLogLimitHit: (account: Account) => void;
  onEditCycle: (account: Account) => void;
  onAssignNext: (account: Account) => void;
}) {
  const activeDay = activeItem
    ? getActiveDayNumber(activeItem.activeDurationMs)
    : 0;
  const warnThreshold = cadenceDays - 1;
  const isNearLimit = activeDay >= warnThreshold;

  return (
    <div className="flex flex-col justify-between gap-5 rounded-lg border bg-card p-6">
      {activeItem ? (
        <>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 grid gap-1">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <span className="size-2 rounded-full bg-emerald-500" />
                <span className="font-medium text-foreground">{title}</span>
                <span>·</span>
                <span className="font-mono tabular-nums">
                  Activated{" "}
                  {activeItem.account.activatedAt
                    ? formatMonthDay(activeItem.account.activatedAt)
                    : "Today"}
                </span>
              </div>

              <h2 className="mt-1 truncate text-xl font-semibold tracking-tight text-foreground">
                {activeItem.account.label || activeItem.account.email}
              </h2>

              <p className="truncate font-mono text-sm text-muted-foreground">
                {activeItem.account.email}
              </p>
            </div>

            <button
              type="button"
              onClick={() => onEditCycle(activeItem.account)}
              title="Adjust activation date"
              className="group grid shrink-0 gap-2 rounded-md p-1.5 -m-1.5 text-left transition-colors hover:bg-muted/60 sm:min-w-48"
            >
              <div className="flex items-center justify-between gap-4 text-xs whitespace-nowrap">
                <span className="flex items-center gap-1.5 text-muted-foreground">
                  <span>Uptime</span>
                  <Pencil className="size-3 opacity-0 transition-opacity group-hover:opacity-100" />
                </span>
                <span
                  className={`font-mono font-medium tabular-nums ${
                    isNearLimit
                      ? "text-amber-600 dark:text-amber-400"
                      : "text-foreground"
                  }`}
                >
                  Day {activeDay} (~{cadenceDays}d avg)
                </span>
              </div>
              <div
                className={`grid gap-1 ${
                  cadenceDays === 14 ? "grid-cols-14" : "grid-cols-7"
                }`}
                aria-hidden="true"
              >
                {Array.from({ length: cadenceDays }, (_, i) => {
                  const filled = i < Math.min(cadenceDays, activeDay);
                  return (
                    <span
                      key={i}
                      className={`h-1.5 rounded-xs ${
                        filled
                          ? isNearLimit
                            ? "bg-amber-500"
                            : "bg-primary"
                          : "bg-muted"
                      }`}
                    />
                  );
                })}
              </div>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              onClick={() => onLogLimitHit(activeItem.account)}
              className="gap-2"
            >
              <RotateCcw className="size-4" />
              <span>Log limit hit</span>
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                onCopy(activeItem.account.id, activeItem.account.email)
              }
              className="gap-2"
            >
              {copiedId === activeItem.account.id ? (
                <Check className="size-4 text-primary" />
              ) : (
                <Copy className="size-4" />
              )}
              <span>
                {copiedId === activeItem.account.id ? "Copied" : "Copy email"}
              </span>
            </Button>
          </div>
        </>
      ) : (
        <div className="flex h-full flex-col justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span className="size-2 rounded-full bg-muted-foreground/50" />
              <span className="font-medium text-foreground">{title}</span>
              <span>·</span>
              <span className="font-mono">~{cadenceDays}d avg</span>
            </div>
            <p className="mt-2 text-sm text-muted-foreground">
              No account assigned to {title}.
            </p>
          </div>
          {nextReady && (
            <div>
              <Button
                variant={slot === "app" ? "default" : "secondary"}
                onClick={() => onAssignNext(nextReady.account)}
                className="gap-2"
              >
                <ArrowRightLeft className="size-4" />
                <span>
                  Set {nextReady.account.label || nextReady.account.email} for{" "}
                  {slot === "api" ? "API" : "App"}
                </span>
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function SidebarNavButton({
  active,
  icon,
  label,
  onClick,
}: {
  active: boolean;
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex h-9 w-full items-center gap-3 rounded-md px-2.5 text-sm font-medium transition-colors ${
        active
          ? "bg-sidebar-accent text-sidebar-accent-foreground"
          : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-foreground"
      }`}
    >
      <span className="flex w-4 shrink-0 items-center justify-center">
        {icon}
      </span>
      <span>{label}</span>
    </button>
  );
}

function MobileTabButton({
  active,
  icon,
  label,
  onClick,
}: {
  active: boolean;
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex flex-col items-center justify-center gap-1 py-2.5 text-xs font-medium transition-colors ${
        active ? "text-primary" : "text-muted-foreground"
      }`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}

function StatusLabel({ status }: { status: ComputedAccountState["status"] }) {
  const dotColor =
    status === "ready"
      ? "bg-emerald-500"
      : status === "cooling"
        ? "bg-amber-500"
        : status === "active"
          ? "bg-primary"
          : "bg-muted-foreground/60";

  const text =
    status === "ready"
      ? "Ready"
      : status === "cooling"
        ? "Cooling"
        : status === "active"
          ? "Live"
          : "Protected";

  return (
    <span
      className={`inline-flex items-center gap-2 font-mono text-xs font-medium ${
        status === "protected" ? "text-muted-foreground" : "text-foreground"
      }`}
    >
      <span className={`size-2 rounded-full ${dotColor}`} />
      <span>{text}</span>
    </span>
  );
}

function AccountQueueRow({
  item,
  isCopied,
  onCopy,
  onSetActive,
  onMarkLimitHit,
  onClearCooldown,
  onEdit,
  onToggleProtected,
  onDelete,
}: {
  item: ComputedAccountState;
  isCopied: boolean;
  onCopy: () => void;
  onSetActive: (slot: ServiceSlot) => void;
  onMarkLimitHit: () => void;
  onClearCooldown: () => void;
  onEdit: () => void;
  onToggleProtected: (isProtected: boolean) => void;
  onDelete: () => void;
}) {
  const {
    account,
    status,
    activeSlot,
    remainingMs,
    resetAt,
    cooldownProgress,
    restedMs,
    activeDurationMs,
  } = item;

  const activeDay = getActiveDayNumber(activeDurationMs);
  const cadenceDays = getCadenceDays(activeSlot);

  return (
    <div
      className={`grid grid-cols-1 items-center gap-3 px-4 py-3.5 transition-colors hover:bg-muted/30 sm:px-5 md:grid-cols-[minmax(0,1.6fr)_7rem_minmax(0,1.2fr)_7.5rem_11rem] md:gap-4 ${
        status === "active" ? "bg-muted/20" : ""
      }`}
    >
      {/* Column 1: Account Identity (+ mobile status) */}
      <div className="flex min-w-0 items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-foreground">
            {account.label || account.email}
          </p>
          <p className="truncate font-mono text-xs text-muted-foreground">
            {account.email}
          </p>
        </div>
        <div className="shrink-0 md:hidden">
          <StatusLabel status={status} />
        </div>
      </div>

      {/* Column 2: Desktop Status */}
      <div className="hidden md:block">
        <StatusLabel status={status} />
      </div>

      {/* Column 3: 30-Day Window / Progress */}
      <div className="min-w-0">
        {status === "ready" && (
          <p className="truncate font-mono text-xs tabular-nums text-muted-foreground">
            {resetAt !== null ? formatRested(restedMs, true) : "Never used"}
          </p>
        )}
        {status === "cooling" && (
          <div className="flex items-center gap-3">
            <Progress
              value={cooldownProgress}
              className="w-24 shrink-0 [&_[data-slot=progress-track]]:h-1.5 [&_[data-slot=progress-indicator]]:bg-amber-500"
            />
            <span className="truncate font-mono text-xs font-medium tabular-nums text-foreground">
              {formatRemaining(remainingMs)} left
            </span>
          </div>
        )}
        {status === "active" && (
          <p className="truncate font-mono text-xs font-medium tabular-nums text-foreground">
            {activeSlot === "api" ? "API" : "App"} · Day {activeDay} (~{cadenceDays}d avg)
          </p>
        )}
        {status === "protected" && (
          <p className="truncate font-mono text-xs text-muted-foreground">
            Excluded from rotation
          </p>
        )}
      </div>

      {/* Column 4: Reset / Activated Date */}
      <div className="hidden min-w-0 md:block">
        {status === "cooling" && (
          <span className="font-mono text-xs tabular-nums text-muted-foreground">
            Resets {resetAt ? formatMonthDay(resetAt) : "—"}
          </span>
        )}
        {status === "ready" && (
          <span className="font-mono text-xs tabular-nums text-muted-foreground">
            {resetAt ? `Reset ${formatMonthDay(resetAt)}` : "—"}
          </span>
        )}
        {status === "active" && (
          <span className="font-mono text-xs tabular-nums text-muted-foreground">
            Since{" "}
            {account.activatedAt ? formatMonthDay(account.activatedAt) : "Today"}
          </span>
        )}
        {status === "protected" && (
          <span className="font-mono text-xs text-muted-foreground">—</span>
        )}
      </div>

      {/* Column 5: Fixed-width aligned actions */}
      <div className="flex items-center justify-end gap-1.5">
        {status === "ready" && (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={<Button variant="outline" size="xs" />}
            >
              Set active
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem onClick={() => onSetActive("app")}>
                <ArrowRightLeft className="size-4" />
                Jammify App (~7d avg)
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onSetActive("api")}>
                <ArrowRightLeft className="size-4" />
                Jammify API (~14d avg)
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        {status === "cooling" && (
          <Button variant="ghost" size="xs" onClick={onMarkLimitHit}>
            Adjust
          </Button>
        )}

        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={`Copy ${account.email}`}
          onClick={onCopy}
        >
          {isCopied ? (
            <Check className="size-4 text-primary" />
          ) : (
            <Copy className="size-4 text-muted-foreground" />
          )}
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={`More actions for ${account.email}`}
              />
            }
          >
            <MoreHorizontal className="size-4 text-muted-foreground" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            {status !== "protected" && (
              <DropdownMenuItem onClick={onMarkLimitHit}>
                <Clock className="size-4" />
                {status === "cooling" ? "Adjust limit date" : "Log limit hit"}
              </DropdownMenuItem>
            )}
            {status === "cooling" && (
              <DropdownMenuItem onClick={onClearCooldown}>
                <RotateCcw className="size-4" />
                Mark ready early
              </DropdownMenuItem>
            )}
            {status === "cooling" && (
              <>
                <DropdownMenuItem onClick={() => onSetActive("app")}>
                  <ArrowRightLeft className="size-4" />
                  Force set for App (~7d avg)
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => onSetActive("api")}>
                  <ArrowRightLeft className="size-4" />
                  Force set for API (~14d avg)
                </DropdownMenuItem>
              </>
            )}
            {status === "protected" ? (
              <DropdownMenuItem onClick={() => onToggleProtected(false)}>
                <ShieldOff className="size-4" />
                Allow in rotation
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem onClick={() => onToggleProtected(true)}>
                <Shield className="size-4" />
                Protect from rotation
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onClick={onEdit}>
              <Pencil className="size-4" />
              Edit details
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onClick={onDelete}>
              <Trash2 className="size-4" />
              Remove
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}

function EventLabel({ type }: { type: RotationEvent["type"] }) {
  switch (type) {
    case "limit_hit":
      return (
        <span className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-destructive">
          <span className="size-1.5 rounded-full bg-destructive" />
          Limit hit
        </span>
      );
    case "activated":
      return (
        <span className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-primary">
          <span className="size-1.5 rounded-full bg-primary" />
          Activated
        </span>
      );
    case "reset_cleared":
      return (
        <span className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-muted-foreground">
          <span className="size-1.5 rounded-full bg-emerald-500" />
          Reset cleared
        </span>
      );
    case "added":
      return (
        <span className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-muted-foreground">
          <span className="size-1.5 rounded-full bg-muted-foreground" />
          Added
        </span>
      );
    case "protected":
      return (
        <span className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-muted-foreground">
          <span className="size-1.5 rounded-full bg-muted-foreground/60" />
          Protected
        </span>
      );
    case "unprotected":
      return (
        <span className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-foreground">
          <span className="size-1.5 rounded-full bg-emerald-500" />
          Allowed
        </span>
      );
  }
}
