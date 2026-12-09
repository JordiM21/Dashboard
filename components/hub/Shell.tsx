"use client";

/**
 * The app shell (Design Guide §3): Mac sidebar · work canvas · Player Dock,
 * with the Inspector sliding over the Dock. Also owns store bootstrapping,
 * global shortcuts and the automations of Feature Spec §7.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { sfx, sfxFor } from "@/lib/hub/sound";
import { publishLook } from "@/lib/hub/look";
import KeyboardLayer, { CheatSheet } from "./Keys";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, MotionConfig } from "motion/react";
import { useAuth } from "@/lib/firebase/AuthContext";
import { fetchV1, useLive } from "@/lib/hub/live";
import { initCloud, initStore, getState, setState, useHub } from "@/lib/hub/store";
import { demoSeed, liveSeed } from "@/lib/hub/seed";
import * as A from "@/lib/hub/actions";
import { fx, onFx, toast } from "@/lib/hub/fx";
import { goalProgress, members, mrr, newPaying, payingStudents, receivables } from "@/lib/hub/metrics";
import { streak } from "@/lib/hub/game";
import { monthKey, prevMonth, today } from "@/lib/hub/util";
import type { Area } from "@/lib/hub/types";
import Sidebar from "./Sidebar";
import { Fab, MoreSheet, PlayerChip, PlayerSheet, TabBar } from "./MobileNav";
import Dock from "./Dock";
import { Palette, QuickAdd, Toasts } from "./Overlays";
import { FxLayer } from "./Fx";
import { MenuProvider, AreaDot, Layer, useDropdown } from "./ui";
import { Plus, CaretDown, X } from "@phosphor-icons/react";
import { AppShell } from "@astryxdesign/core/AppShell";
import { Layout, LayoutContent, LayoutPanel, HStack, VStack, StackItem } from "@astryxdesign/core/Layout";
import { Skeleton } from "@astryxdesign/core/Skeleton";
import { Grid } from "@astryxdesign/core/Grid";
import { Heading, Text } from "@astryxdesign/core/Text";
import { Button } from "@astryxdesign/core/Button";
import { IconButton } from "@astryxdesign/core/IconButton";

// Off the first-load path: nothing here is on screen when a page opens. The
// Inspector (with react-markdown) is warmed on idle so the first click is instant.
const loadInspector = () => import("./Inspector");
const Inspector = dynamic(loadInspector, { ssr: false });
const PlanDaySheet = dynamic(() => import("./Sheets").then((m) => m.PlanDaySheet), { ssr: false });
const SettingsSheet = dynamic(() => import("./Sheets").then((m) => m.SettingsSheet), { ssr: false });

export type Rec = { kind: "task" | "student" | "note" | "item" | "goal" | "project" | "tx"; id: string };

interface HubCtx {
  rec: Rec | null;
  inspect: (r: Rec | null) => void;
  palette: () => void;
  quickAdd: (initial?: string) => void;
  planDay: () => void;
  settings: () => void;
  mobile: boolean;
  player: () => void;
}

const Ctx = createContext<HubCtx>(null as unknown as HubCtx);
export const useShell = () => useContext(Ctx);

/** Global Area filter (Feature Spec §2.1). */
export function useArea() {
  const s = useHub();
  const area = s.ui.area;
  const match = useCallback((areaId: string | null | undefined) => area === "all" || areaId === area, [area]);
  return { area, match, areas: s.areas.filter((a) => a.active && !a.archivedAt).sort((a, b) => a.sort - b.sort) };
}

const isTyping = (e: KeyboardEvent) => {
  const t = e.target as HTMLElement;
  return t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName);
};

/** Snaps to the layout breakpoints (768 / 1280 / 1440) so dragging a window edge doesn't re-render the shell per pixel. */
const widthBucket = (w: number) => (w < 768 ? 767 : w < 1280 ? 1279 : w < 1440 ? 1439 : 1600);

function useWidth() {
  // The shell only renders client-side, so the real width is known on first paint — no desktop flash on phones.
  const [w, setW] = useState(() => (typeof window === "undefined" ? 1600 : widthBucket(innerWidth)));
  useEffect(() => {
    const f = () => setW(widthBucket(innerWidth));
    f();
    addEventListener("resize", f);
    return () => removeEventListener("resize", f);
  }, []);
  return w;
}

/** The signed-out demo is a local-preview tool; a deployed Hub always asks for sign-in. */
const DEMO_ALLOWED = process.env.NODE_ENV === "development" || process.env.NEXT_PUBLIC_HUB_DEMO === "1";

export default function Shell({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const signedIn = !!user;
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (loading) return;
    setReady(false);
    // Decide on auth, not live.mode: on a hard load this effect runs before LiveProvider's
    // (children first), so live.mode still reads "demo" for a signed-in user for one commit.
    if (!signedIn) {
      if (!DEMO_ALLOWED) return void router.replace("/login");
      initStore("demo", demoSeed);
      setReady(true);
    } else {
      return initCloud(() => fetchV1().then((v1) => liveSeed(v1.tasks, v1.projects)), () => setReady(true));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, signedIn]);

  if (!ready) return <BootSkeleton />;
  return <Ready>{children}</Ready>;
}

function BootSkeleton() {
  return (
    <section className="hub boot">
      <VStack as="aside" className="sidebar" gap={3} padding={3}>
        {Array.from({ length: 9 }, (_, i) => (
          <Skeleton key={i} height={24} />
        ))}
      </VStack>
      <main className="main">
        <VStack gap={6} padding={8}>
          <Skeleton height={44} width={340} />
          <Grid columns={{ minWidth: 280, max: 2, repeat: "fit" }} gap={4}>
            <Skeleton height={220} />
            <Skeleton height={220} />
          </Grid>
        </VStack>
      </main>
      <aside className="right" />
    </section>
  );
}

function Ready({ children }: { children: ReactNode }) {
  const s = useHub();
  const live = useLive();
  const router = useRouter();
  const pathname = usePathname();
  const width = useWidth();
  const [rec, setRec] = useState<Rec | null>(null);
  const [pal, setPal] = useState(false);
  const [qa, setQa] = useState<string | null>(null);
  const [plan, setPlan] = useState(false);
  const [settings, setSettings] = useState(false);
  const [cheats, setCheats] = useState(false);
  const [more, setMore] = useState(false);
  const [player, setPlayer] = useState(false);
  const mobile = width < 768;

  const sb = s.settings.sidebar === "auto" ? (width < 1280 ? "rail" : "open") : s.settings.sidebar;
  const dock = s.settings.dock === "auto" ? (width < 1440 ? "rail" : "open") : s.settings.dock;

  // theme
  useEffect(() => {
    const apply = () => {
      const t = s.settings.theme === "system" ? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light") : s.settings.theme;
      document.documentElement.setAttribute("data-theme", t);
      try {
        localStorage.setItem("theme", t);
      } catch {}
    };
    apply();
    const mq = matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [s.settings.theme]);

  // appearance: the theme root reads it from here (it mounts before the store)
  useEffect(() => publishLook(s.settings.look), [s.settings.look]);

  // close the inspector (and phone sheets) on navigation
  useEffect(() => {
    setRec(null);
    setMore(false);
  }, [pathname]);

  const ctx = useMemo<HubCtx>(
    () => ({
      rec,
      inspect: setRec,
      palette: () => setPal(true),
      quickAdd: (initial = "") => setQa(initial),
      planDay: () => setPlan(true),
      settings: () => setSettings(true),
      mobile,
      player: () => setPlayer(true),
    }),
    [rec, mobile]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPal((v) => !v);
      } else if (e.key === "Escape" && rec && !pal && qa === null && !document.querySelector(".sheet, dialog[open], .kbd-ring") && !isTyping(e)) {
        setRec(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [rec, pal, qa]);

  // Quick actions ("macros") fired by the keyboard layer.
  const run = useCallback(
    (id: string) => {
      const st = getState();
      const areas = st.areas.filter((a) => a.active && !a.archivedAt).sort((a, b) => a.sort - b.sort);
      const cycle = (by: number) => {
        const ids = ["all", ...areas.map((a) => a.id)];
        A.setUi({ area: ids[(ids.indexOf(st.ui.area) + by + ids.length) % ids.length] });
        sfx.toggle();
      };
      const actions: Record<string, () => void> = {
        palette: () => setPal(true),
        quickAdd: () => setQa(""),
        newNote: () => setRec({ kind: "note", id: A.addNote({ title: "Untitled", areaId: st.ui.area === "all" ? "let" : st.ui.area }).id }),
        planDay: () => setPlan(true),
        review: () => router.push("/goals/review"),
        prevArea: () => cycle(-1),
        nextArea: () => cycle(1),
        allAreas: () => A.setUi({ area: "all" }),
        theme: () => A.setSettings({ theme: document.documentElement.dataset.theme === "dark" ? "light" : "dark" }),
        sidebar: () => A.setSettings({ sidebar: sb === "rail" ? "open" : "rail" }),
        dock: () => A.setSettings({ dock: dock === "rail" ? "open" : "rail" }),
        settings: () => setSettings(true),
        help: () => setCheats(true),
      };
      actions[id]?.();
    },
    [rec, sb, dock, router]
  );

  // Sound: every click gets its cue, every page change a breath of air.
  useEffect(() => {
    const down = (e: PointerEvent) => e.button === 0 && sfxFor(e.target as Element);
    document.addEventListener("pointerdown", down, true);
    const off = onFx((e) => {
      if (e.type === "xp") setTimeout(sfx.xp, 520);
      if (e.type === "levelup") sfx.levelup();
      if (e.type === "achievement") setTimeout(sfx.achievement, 120);
      if (e.type === "boss-defeated") sfx.levelup();
    });
    return () => {
      document.removeEventListener("pointerdown", down, true);
      off();
    };
  }, []);
  const firstPath = useRef(true);
  useEffect(() => {
    if (firstPath.current) return void (firstPath.current = false);
    sfx.page();
  }, [pathname]);
  const hadRec = useRef(false);
  useEffect(() => {
    if (!!rec !== hadRec.current) (rec ? sfx.open : sfx.close)();
    hadRec.current = !!rec;
  }, [rec]);

  useAutomations();

  useEffect(() => {
    const idle = window.requestIdleCallback ?? ((f: () => void) => setTimeout(f, 1500));
    idle(() => void loadInspector());
  }, []);

  return (
    <MotionConfig reducedMotion={s.settings.game === "off" || s.settings.look?.motion === "off" ? "always" : "user"}>
      <Ctx.Provider value={ctx}>
        <MenuProvider>
          {mobile ? (
            <section className="hub hub-mobile" data-inspector={rec ? "open" : "closed"}>
              <main className="main" id="main">
                {children}
              </main>
              <Fab onClick={() => setQa("")} hidden={!!rec || more || player} />
              <TabBar onMore={() => setMore(!more)} moreOpen={more} />
              <Layer open={!!rec}>
                <AnimatePresence>{rec && <Inspector key={rec.kind + rec.id} rec={rec} onClose={() => setRec(null)} mobile />}</AnimatePresence>
              </Layer>
              <MoreSheet open={more} onClose={() => setMore(false)} onSearch={() => setPal(true)} onSettings={() => setSettings(true)} />
              {s.settings.game !== "off" && <PlayerSheet open={player} onClose={() => setPlayer(false)} />}
            </section>
          ) : (
            <AppShell sideNav={<Sidebar rail={sb === "rail"} />} mobileNav={false} variant="elevated">
              <Layout
                content={
                  <LayoutContent role="main" padding={0}>
                    {children}
                  </LayoutContent>
                }
                end={
                  <LayoutPanel width={rec ? 440 : dock === "rail" ? 72 : 300} padding={0} isScrollable={false} label="Player dock">
                    {/* ponytail: legacy Dock + Inspector keep their own frame until they move to Astryx. */}
                    <aside className="right hub-right" data-dock={dock} data-inspector={rec ? "open" : "closed"}>
                      {s.settings.game !== "off" ? <Dock rail={dock === "rail" && !rec} /> : <aside className="dock" />}
                      <Layer open={!!rec}>
                        <AnimatePresence>{rec && <Inspector key={rec.kind + rec.id} rec={rec} onClose={() => setRec(null)} />}</AnimatePresence>
                      </Layer>
                    </aside>
                  </LayoutPanel>
                }
              />
            </AppShell>
          )}
          <Palette open={pal} onClose={() => setPal(false)} />
          <QuickAdd value={qa} onClose={() => setQa(null)} />
          <PlanDaySheet open={plan} onClose={() => setPlan(false)} />
          <SettingsSheet open={settings} onClose={() => setSettings(false)} />
          <CheatSheet open={cheats} onClose={() => setCheats(false)} />
          <KeyboardLayer run={run} />
          <Toasts />
          {s.settings.game !== "off" && <FxLayer />}
          <p id="hub-live" className="sr-only" aria-live="polite" />
        </MenuProvider>
      </Ctx.Provider>
    </MotionConfig>
  );
}

/**
 * Toolbar (§3): page title, the Area filter (one compact pill; the sidebar
 * Areas list drives the same state), optional view switch, "+ New".
 * Pass areas={false} on screens the filter doesn't apply to.
 */
export function Toolbar({ title, children, areas: aware = true }: { title: string; children?: ReactNode; areas?: boolean }) {
  const { area, areas } = useArea();
  const { quickAdd, mobile, player } = useShell();
  const game = useHub().settings.game !== "off";
  if (mobile)
    return (
      <header className="toolbar toolbar-mobile">
        <HStack gap={2} vAlign="center" width="100%">
          <Heading level={2} accessibilityLevel={1} className="toolbar-title">{title}</Heading>
          {aware && <AreaFilter area={area} areas={areas} />}
          <StackItem size="fill" />
          {game && <PlayerChip onClick={player} />}
        </HStack>
        {children && <HStack gap={2} vAlign="center" wrap="wrap" className="toolbar-tools">{children}</HStack>}
      </header>
    );
  return (
    <HStack as="header" className="toolbar" gap={3} vAlign="center" paddingInline={8}>
      <Heading level={2} accessibilityLevel={1}>{title}</Heading>
      {aware && <AreaFilter area={area} areas={areas} />}
      <HStack gap={2} vAlign="center" hAlign="end" width="100%">
        {children}
        <Button label="New" variant="primary" icon={<Plus weight="bold" />} tooltip="New (N)" onClick={() => quickAdd("")} />
      </HStack>
    </HStack>
  );
}

function AreaFilter({ area, areas }: { area: string; areas: Area[] }) {
  const drop = useDropdown();
  const cur = areas.find((a) => a.id === area);
  return (
    <HStack gap={0.5} vAlign="center">
      <Button
        label={cur?.name ?? "All areas"}
        size="sm"
        variant={cur ? "secondary" : "ghost"}
        tooltip="Filter by area · [ and ] to cycle"
        icon={cur ? <AreaDot area={cur} /> : undefined}
        endContent={<CaretDown />}
        onClick={(e) =>
          drop(e, [
            { label: "All areas", hint: area === "all" ? "✓" : "\\", onClick: () => A.setUi({ area: "all" }) },
            { sep: true, label: "" },
            ...areas.map((a) => ({ label: a.name, icon: <AreaDot area={a} />, hint: a.id === area ? "✓" : "", onClick: () => A.setUi({ area: a.id }) })),
          ])
        }
      />
      {cur && <IconButton label="Clear area filter" tooltip="Clear (\)" size="sm" variant="ghost" icon={<X />} onClick={() => A.setUi({ area: "all" })} />}
    </HStack>
  );
}

/* ---------------------------------------------------------------- automations */

function useAutomations() {
  const s = useHub();
  const live = useLive();
  const lastMrr = useRef<number | null>(null);

  useEffect(() => {
    if (!live.ready) return;
    const st = getState();
    const paying = payingStudents(live, st);
    const month = monthKey();

    // Seed the "already rewarded" set once so history never pays out retroactively.
    if (A.markAutomation("seen-init")) {
      A.markAutomation(`feedback:${month}`);
      st.game.seenActive.length === 0 && setSeen(paying.map((p) => p.id));
      return;
    }

    // New paying student → +500 XP and the onboarding template.
    for (const p of paying) {
      if (getState().game.seenActive.includes(p.id)) continue;
      setSeen([...getState().game.seenActive, p.id]);
      A.award(500, `New paying student · ${p.name}`, "student", "let", "student:" + p.id);
      const n = A.applyTemplate("tpl-onboard", { studentId: p.id });
      if (n) toast(`Onboarding: ${n} tasks created for ${p.name}`);
    }

    // Parent feedback task per active student on the 1st.
    if (A.markAutomation(`feedback:${month}`)) {
      const lastMonth = prevMonth(month);
      for (const p of paying) {
        const g = live.groups.find((x) => x.name.trim().toLowerCase() === (p.classGroup ?? "").trim().toLowerCase());
        const logs = getState().lessons.filter((l) => l.groupId === g?.id && l.date.startsWith(lastMonth));
        const att = logs.length ? Math.round((logs.filter((l) => l.attendance[p.id]).length / logs.length) * 100) : null;
        A.addTask({
          title: `Monthly feedback · ${p.name}`,
          areaId: "let",
          priority: 2,
          estimate: 10,
          due: `${month}-07`,
          studentId: p.id,
          notes: `Attendance last month: ${att == null ? "no logs" : att + "%"}\nTopics: ${logs.map((l) => l.topic).join(", ") || "—"}`,
        });
      }
    }

    // Overdue payment → follow-up task.
    for (const r of receivables(live, st)) {
      if (r.status !== "late") continue;
      // One open follow-up per student is enough, whatever the due date says.
      if (getState().tasks.some((t) => t.studentId === r.student.id && t.title.startsWith("Follow up with") && !t.archivedAt && t.status !== "done")) continue;
      if (A.markAutomation(`follow:${r.student.id}:${r.student.nextPayment}`)) {
        A.addTask({ title: `Follow up with ${r.student.name}'s parent`, areaId: "let", priority: 1, due: today(), studentId: r.student.id, notes: `Payment ${r.days} days overdue.` });
      }
    }

    // Recurring local expenses → this month's entry.
    for (const e of st.expenses) {
      if (!e.recurring || e.archivedAt || e.date.startsWith(month)) continue;
      if (st.expenses.some((x) => x.description === e.description && x.date.startsWith(month))) continue;
      if (A.markAutomation(`rexp:${e.description}:${month}`)) A.addExpense({ ...e, date: `${month}-01`, archivedAt: null });
    }
  }, [live, s.lessons.length]);

  // Achievements and bosses — settled after edits, not re-walked on every keystroke.
  useEffect(() => {
    if (!live.ready) return;
    const t = setTimeout(() => checkTrophies(getState()), 400);
    return () => clearTimeout(t);

    function checkTrophies(st: typeof s) {
      if (live.groups.some((g) => members(g, live.students).length >= (st.groupMeta[g.id]?.capacity ?? 4))) A.unlock("full-house");
      if (st.game.inboxZeroDays.length >= 10) A.unlock("zero-inbox");
      if (streak(st).longest >= 30) A.unlock("iron-streak");
      if (newPaying(live, st, monthKey()).length >= 5) A.unlock("recruiter");
      const months = st.monthly.map((m) => m.month);
      if (months.some((m) => months.includes(prevMonth(m)) && months.includes(prevMonth(m, 2)))) A.unlock("bookkeeper");
      for (const g of st.goals) {
        if (g.archivedAt || g.horizon === "someday") continue;
        if (goalProgress(g, st, live).defeated && A.markAutomation(`boss:${g.id}`)) {
          A.unlock("boss-slayer");
          if (st.settings.game === "full") fx({ type: "boss-defeated", goalId: g.id });
        }
    }
    const m = mrr(live, st);
    if (lastMrr.current !== null && m > lastMrr.current) fx({ type: "boss-damage", amount: m - lastMrr.current });
    lastMrr.current = m;
    }
  }, [s, live]);
}

function setSeen(ids: string[]) {
  setState((st) => ({ ...st, game: { ...st.game, seenActive: ids } }));
}

