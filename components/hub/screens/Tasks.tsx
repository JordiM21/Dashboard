"use client";

/** Tasks (§5.3 rebuild): Projects · List · Board · Week. The list itself is the focal point. */
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { sfx } from "@/lib/hub/sound";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { CaretLeft, CaretRight, CaretDown, Plus, Warning, X, Circle } from "@phosphor-icons/react";
import { VStack, HStack, StackItem } from "@astryxdesign/core/Layout";
import { Heading, Text } from "@astryxdesign/core/Text";
import { Card } from "@astryxdesign/core/Card";
import { ClickableCard } from "@astryxdesign/core/ClickableCard";
import { Grid } from "@astryxdesign/core/Grid";
import { Button } from "@astryxdesign/core/Button";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Badge } from "@astryxdesign/core/Badge";
import { useHub } from "@/lib/hub/store";
import * as A from "@/lib/hub/actions";
import { taskXp } from "@/lib/hub/game";
import { projectProgress } from "@/lib/hub/metrics";
import { addDays, dayName, dayOf, formatDateDMY, monthName, relDay, today, weekStart } from "@/lib/hub/util";
import type { Project, Task, TaskStatus } from "@/lib/hub/types";
import { Toolbar, useArea, useShell } from "../Shell";
import TaskRow, { projectColor, rowMotion, taskColor, useTaskMenu } from "../TaskRow";
import { AreaDot, Empty, Fade, IconByName, Progress, Segmented, useDrop, useDropdown, useLongPress, useCoarse } from "../ui";
import { coverCss } from "../Customize";

type View = "projects" | "list" | "board" | "week";
interface Filters {
  status: "open" | "done" | "all";
  priority: 0 | 1 | 2 | 3;
  project: string; // "" = any
}
const DEFAULT: Filters = { status: "open", priority: 0, project: "" };

/** Saved filters persist per view on this device. */
function useFilters(view: View): [Filters, (f: Partial<Filters>) => void] {
  const [f, setF] = useState<Filters>(DEFAULT);
  useEffect(() => {
    try {
      setF({ ...DEFAULT, ...JSON.parse(localStorage.getItem(`hub:filters:${view}`) ?? "{}") });
    } catch {
      setF(DEFAULT);
    }
  }, [view]);
  return [
    f,
    (p) =>
      setF((cur) => {
        const next = { ...cur, ...p };
        try {
          localStorage.setItem(`hub:filters:${view}`, JSON.stringify(next));
        } catch {}
        return next;
      }),
  ];
}

export default function Tasks() {
  const s = useHub();
  const view = s.ui.taskView;
  const [f, setF] = useFilters(view);
  const { match, area } = useArea();
  const drop = useDropdown();
  const { mobile } = useShell();
  // Each area remembers its own view (LET on List, Relationship on Week…); All areas keeps opening on Projects.
  useEffect(() => {
    if (area === "all") return;
    try {
      const v = localStorage.getItem(`hub:taskView:${area}`) as View | null;
      if (v) A.setUi({ taskView: v });
    } catch {}
  }, [area]);
  const setView = (v: View) => {
    A.setUi({ taskView: v });
    try {
      if (area !== "all") localStorage.setItem(`hub:taskView:${area}`, v);
    } catch {}
  };

  const tasks = useMemo(
    () =>
      s.tasks.filter(
        (t) =>
          !t.archivedAt &&
          t.status !== "dropped" &&
          t.status !== "inbox" &&
          match(t.areaId) &&
          (f.status === "all" || (f.status === "done" ? t.status === "done" : t.status !== "done") || view === "board") &&
          (!f.priority || t.priority === f.priority) &&
          (!f.project || t.projectId === f.project)
      ),
    [s.tasks, match, f, view]
  );
  const active = (f.status !== "open" ? 1 : 0) + (f.priority ? 1 : 0) + (f.project ? 1 : 0);
  const projectName = s.projects.find((p) => p.id === f.project)?.title;

  return (
    <>
      <Toolbar title="Tasks">
        <Segmented
          label="View"
          size="sm"
          value={view}
          onChange={setView}
          options={[
            { value: "projects", label: "Projects" },
            { value: "list", label: "List" },
            { value: "board", label: "Board" },
            { value: "week", label: "Week" },
          ]}
        />
      </Toolbar>
      <VStack gap={4} padding={mobile ? 4 : 8} maxWidth={1280}>
        <Text color="secondary">{view === "projects" ? "Things you deliver, made of tasks. Done when its tasks are." : "What you’ve decided to do. A day is optional."}</Text>
        {view !== "projects" && (
          <HStack gap={2} vAlign="center" wrap="wrap">
            {view !== "board" && (
              <Button size="sm" variant={f.status !== "open" ? "secondary" : "ghost"} label={`Status: ${f.status[0].toUpperCase() + f.status.slice(1)}`} endContent={<CaretDown />} onClick={(e) => drop(e, (["open", "done", "all"] as const).map((v) => ({ label: v[0].toUpperCase() + v.slice(1), hint: f.status === v ? "✓" : "", onClick: () => setF({ status: v }) })))} />
            )}
            <Button size="sm" variant={f.priority ? "secondary" : "ghost"} label={`Priority: ${f.priority ? `P${f.priority}` : "Any"}`} endContent={<CaretDown />} onClick={(e) => drop(e, ([0, 1, 2, 3] as const).map((v) => ({ label: v ? `P${v}` : "Any", hint: f.priority === v ? "✓" : "", onClick: () => setF({ priority: v }) })))} />
            <Button
              size="sm"
              variant={f.project ? "secondary" : "ghost"}
              label={`Project: ${projectName ?? "Any"}`}
              endContent={<CaretDown />}
              onClick={(e) => drop(e, [{ label: "Any project", onClick: () => setF({ project: "" }) }, ...s.projects.filter((p) => !p.archivedAt && match(p.areaId)).map((p) => ({ label: p.title, hint: f.project === p.id ? "✓" : "", onClick: () => setF({ project: p.id }) }))])}
            />
            {active > 0 && <Button size="sm" variant="ghost" icon={<X />} label={`Clear ${active}`} onClick={() => setF(DEFAULT)} />}
            <StackItem size="fill">{null}</StackItem>
            {view === "list" && (
              <Segmented label="Group by" size="sm" value={s.ui.listGroup} onChange={(v) => A.setUi({ listGroup: v })} options={[{ value: "area", label: "Area" }, { value: "project", label: "Project" }, { value: "priority", label: "Priority" }, { value: "date", label: "Date" }]} />
            )}
          </HStack>
        )}
        <Fade k={view}>
          {view === "list" && <ListView tasks={tasks} />}
          {view === "board" && <BoardView tasks={tasks} />}
          {view === "week" && <WeekView tasks={tasks} />}
          {view === "projects" && <ProjectsView />}
        </Fade>
      </VStack>
    </>
  );
}

/* ---------------------------------------------------------------- list */

function dateBucket(t: Task): [number, string] {
  const d = t.status === "done" ? dayOf(t.completedAt) : t.scheduled ?? t.due;
  const t0 = today();
  if (!d) return [6, "No date"];
  if (t.status === "done") return [d === t0 ? 1 : 0, d === t0 ? "Done today" : "Done earlier"];
  if (d < t0) return [0, "Overdue"];
  if (d === t0) return [1, "Today"];
  if (d === addDays(t0, 1)) return [2, "Tomorrow"];
  if (d < addDays(weekStart(), 7)) return [3, "This week"];
  if (d < addDays(weekStart(), 14)) return [4, "Next week"];
  return [5, "Later"];
}

const PRIORITY_LABEL = { 1: "P1 · Must do", 2: "P2 · Should do", 3: "P3 · Could do" } as const;

/** Collapsed list groups, remembered on this device. */
function useCollapsed(): [Set<string>, (key: string) => void] {
  const [c, setC] = useState<Set<string>>(new Set());
  useEffect(() => {
    try {
      setC(new Set(JSON.parse(localStorage.getItem("hub:collapsed:list") ?? "[]")));
    } catch {}
  }, []);
  return [
    c,
    (key) =>
      setC((cur) => {
        const next = new Set(cur);
        next.has(key) ? next.delete(key) : next.add(key);
        try {
          localStorage.setItem("hub:collapsed:list", JSON.stringify([...next]));
        } catch {}
        return next;
      }),
  ];
}

function GroupHead({ label, count, open, onToggle, sub }: { label: ReactNode; count: number; open: boolean; onToggle: () => void; sub?: boolean }) {
  return (
    <HStack className="list-group-head" data-sub={sub} gap={2} vAlign="center">
      <IconButton size="sm" variant="ghost" label={open ? "Collapse group" : "Expand group"} icon={<CaretDown style={{ rotate: open ? "0deg" : "-90deg", transition: "rotate var(--duration-fast)" }} />} onClick={onToggle} />
      <HStack gap={2} vAlign="center">
        {sub ? (
          <Text weight="medium">
            <HStack as="span" gap={1.5} vAlign="center">{label}</HStack>
          </Text>
        ) : (
          <Heading level={4}>
            <HStack as="span" gap={1.5} vAlign="center">{label}</HStack>
          </Heading>
        )}
      </HStack>
      <Text type="supporting" hasTabularNumbers>{String(count)}</Text>
    </HStack>
  );
}

function projectBuckets(items: Task[], projects: Project[]) {
  const m = new Map<string, { key: string; label: ReactNode; items: Task[] }>();
  for (const t of items) {
    const p = projects.find((x) => x.id === t.projectId);
    const key = p?.id ?? "none";
    if (!m.has(key))
      m.set(key, {
        key,
        label: p ? (
          <>
            <Circle weight="fill" size={10} color={projectColor(p)} /> <Link href={`/tasks/p/${p.id}`}>{p.title}</Link>
          </>
        ) : (
          "No project"
        ),
        items: [],
      });
    m.get(key)!.items.push(t);
  }
  return [...m.values()].sort((a, b) => (a.key === "none" ? 1 : b.key === "none" ? -1 : b.items.length - a.items.length));
}

function Rows({ items, showProject }: { items: Task[]; showProject: boolean }) {
  return (
    <AnimatePresence initial={false}>
      {items.map((t) => (
        <motion.div key={t.id} {...rowMotion}>
          <TaskRow t={t} showProject={showProject} />
        </motion.div>
      ))}
    </AnimatePresence>
  );
}

function ListView({ tasks }: { tasks: Task[] }) {
  const s = useHub();
  const by = s.ui.listGroup;
  const [collapsed, toggle] = useCollapsed();
  const groups = useMemo(() => {
    const m = new Map<string, { key: string; label: ReactNode; order: number; items: Task[] }>();
    for (const t of tasks) {
      let key: string, label: ReactNode, order: number;
      if (by === "area") {
        const a = s.areas.find((x) => x.id === t.areaId);
        key = t.areaId;
        order = a?.sort ?? 99;
        label = (
          <>
            <AreaDot area={a} /> {a?.name}
          </>
        );
      } else if (by === "project") {
        const p = s.projects.find((x) => x.id === t.projectId);
        key = t.projectId ?? "none";
        order = p ? 0 : 1;
        label = p ? (
          <>
            <Circle weight="fill" size={10} color={projectColor(p)} /> <Link href={`/tasks/p/${p.id}`}>{p.title}</Link>
          </>
        ) : (
          "No project"
        );
      } else if (by === "priority") {
        key = "p" + t.priority;
        order = t.priority;
        label = PRIORITY_LABEL[t.priority];
      } else {
        const [o, l] = dateBucket(t);
        key = l;
        order = o;
        label = l;
      }
      if (!m.has(key)) m.set(key, { key, label, order, items: [] });
      m.get(key)!.items.push(t);
    }
    return [...m.values()].sort((a, b) => a.order - b.order).map((g) => ({ ...g, items: g.items.sort((a, b) => a.priority - b.priority || (a.scheduled ?? a.due ?? "9").localeCompare(b.scheduled ?? b.due ?? "9")) }));
  }, [tasks, by, s.areas, s.projects]);

  if (!tasks.length) return <Empty text="No tasks match these filters." />;
  return (
    <Card padding={4}>
      {groups.map((g) => {
        const gk = `${by}:${g.key}`;
        const open = !collapsed.has(gk);
        // Inside an area, split by project so a long area list reads as a few small piles.
        const subs = by === "area" ? projectBuckets(g.items, s.projects) : null;
        return (
          <VStack as="section" key={g.key} className="list-group" gap={0}>
            <GroupHead label={g.label} count={g.items.length} open={open} onToggle={() => toggle(gk)} />
            {open &&
              (subs && subs.length > 1 ? (
                subs.map((sb) => {
                  const sk = `${gk}:${sb.key}`;
                  const subOpen = !collapsed.has(sk);
                  return (
                    <VStack key={sb.key} className="list-sub" gap={0}>
                      <GroupHead sub label={sb.label} count={sb.items.length} open={subOpen} onToggle={() => toggle(sk)} />
                      {subOpen && <Rows items={sb.items} showProject={false} />}
                    </VStack>
                  );
                })
              ) : (
                <Rows items={g.items} showProject={by !== "project"} />
              ))}
          </VStack>
        );
      })}
    </Card>
  );
}

/* ---------------------------------------------------------------- board */

const COLS: { status: TaskStatus; label: string }[] = [
  { status: "next", label: "Next" },
  { status: "doing", label: "Doing" },
  { status: "waiting", label: "Waiting" },
  { status: "done", label: "Done" },
];

function TaskCard({ t, style }: { t: Task; style?: CSSProperties }) {
  const s = useHub();
  const { inspect } = useShell();
  const menu = useTaskMenu();
  const pressed = useRef<Task | null>(null);
  const lp = useLongPress((pt) => {
    if (!pressed.current) return;
    sfx.open();
    menu(pt, pressed.current);
  });
  const press = (t: Task) => ({ ...lp, onPointerDown: (e: React.PointerEvent) => ((pressed.current = t), lp.onPointerDown(e)) });
  const p = s.projects.find((x) => x.id === t.projectId);
  return (
    <motion.button
      layout
      layoutId={"card" + t.id}
      transition={{ type: "spring", stiffness: 500, damping: 40 }}
      className="board-card"
      draggable
      onDragStart={(e) => (e as unknown as React.DragEvent).dataTransfer.setData("text/plain", t.id)}
      onClick={() => inspect({ kind: "task", id: t.id })}
      onContextMenu={(e) => menu(e, t)}
      {...press(t)}
      style={{ "--c": taskColor(s, t), ...style } as CSSProperties}
    >
      <Text weight="medium" hasStrikethrough={t.status === "done"} color={t.status === "done" ? "secondary" : "primary"}>{t.title}</Text>
      <HStack gap={1.5} vAlign="center" wrap="wrap">
        <Badge variant={t.priority === 1 ? "error" : "neutral"} label={`P${t.priority}`} />
        {(t.due ?? t.scheduled) && <Text type="supporting">{relDay(t.due ?? t.scheduled)}</Text>}
        {t.estimate ? <Text type="supporting">{`${t.estimate}m`}</Text> : null}
        {t.status === "waiting" && t.waitingOn && <Badge variant="warning" label={t.waitingOn} />}
      </HStack>
      {p && <Text type="supporting" maxLines={1}>{p.title}</Text>}
    </motion.button>
  );
}

function BoardCol({ status, label, tasks }: { status: TaskStatus; label: string; tasks: Task[] }) {
  const [all, setAll] = useState(false);
  const { over, props } = useDrop((id) => (status === "done" ? A.completeTask(id) : A.updateTask(id, { status, completedAt: null })));
  const shown = status === "done" && !all ? tasks.slice(0, 5) : tasks;
  return (
    <VStack className="board-col" gap={2} data-over={over} {...props}>
      <HStack gap={2} vAlign="center" paddingInline={1}>
        <Heading level={4}>{label}</Heading>
        <Badge label={String(tasks.length)} />
      </HStack>
      <AnimatePresence initial={false}>
        {shown.map((t) => (
          <TaskCard key={t.id} t={t} />
        ))}
      </AnimatePresence>
      {status === "done" && tasks.length > 5 && <Button size="sm" variant="ghost" label={all ? "Collapse" : `+${tasks.length - 5} more done`} onClick={() => setAll(!all)} />}
    </VStack>
  );
}

function BoardView({ tasks }: { tasks: Task[] }) {
  return (
    <Grid columns={{ minWidth: 180, max: 4, repeat: "fit" }} gap={3} className="board">
      {COLS.map((c) => (
        <BoardCol
          key={c.status}
          {...c}
          tasks={tasks.filter((t) => t.status === c.status).sort((a, b) => (c.status === "done" ? (b.completedAt ?? "").localeCompare(a.completedAt ?? "") : a.priority - b.priority))}
        />
      ))}
    </Grid>
  );
}

/* ---------------------------------------------------------------- week */

export function DayCol({ date, tasks }: { date: string; tasks: Task[] }) {
  const s = useHub();
  const { inspect } = useShell();
  const menu = useTaskMenu();
  const pressed = useRef<Task | null>(null);
  const lp = useLongPress((pt) => {
    if (!pressed.current) return;
    sfx.open();
    menu(pt, pressed.current);
  });
  const press = (t: Task) => ({ ...lp, onPointerDown: (e: React.PointerEvent) => ((pressed.current = t), lp.onPointerDown(e)) });
  const { over, props } = useDrop((id) => A.updateTask(id, { scheduled: date }));
  const isToday = date === today();
  const col = useRef<HTMLElement>(null);
  useEffect(() => {
    // Centre today in the sideways-scrolling week (phones) without moving the page vertically.
    const c = col.current;
    const w = c?.parentElement;
    if (isToday && c && w && w.scrollWidth > w.clientWidth) w.scrollLeft = c.offsetLeft - (w.clientWidth - c.offsetWidth) / 2;
  }, [isToday]);
  const mins = tasks.filter((t) => t.status !== "done").reduce((a, t) => a + (t.estimate ?? 0), 0);
  const game = s.settings.game !== "off";
  return (
    <VStack ref={col} className="week-col" gap={2} data-over={over} {...props} style={isToday ? { background: "var(--color-background-surface)", boxShadow: "var(--shadow-low)" } : undefined}>
      <VStack className="week-head" data-today={isToday} gap={0}>
        <Text type="label" color={isToday ? "accent" : "secondary"}>{isToday ? "Today" : dayName(date)}</Text>
        <Heading level={3} color={isToday ? "accent" : "primary"}>{String(Number(date.slice(8)))}</Heading>
        <Text type="supporting">{mins ? `${Math.round(mins / 6) / 10}h planned` : " "}</Text>
      </VStack>
      <AnimatePresence initial={false}>
        {tasks.map((t) => {
          return (
            <motion.button
              key={t.id}
              layout
              layoutId={"wk" + t.id}
              transition={{ type: "spring", stiffness: 500, damping: 40 }}
              className="ev-card"
              data-done={t.status === "done"}
              draggable
              onDragStart={(e) => (e as unknown as React.DragEvent).dataTransfer.setData("text/plain", t.id)}
              onClick={() => inspect({ kind: "task", id: t.id })}
              onContextMenu={(e) => menu(e, t)}
      {...press(t)}
              style={{ "--c": taskColor(s, t) } as CSSProperties}
            >
              <Text weight="medium" hasStrikethrough={t.status === "done"}>{t.title}</Text>
              <HStack gap={1.5} wrap="wrap">
                <Text type="supporting">{`P${t.priority}`}</Text>
                {t.estimate ? <Text type="supporting">{`${t.estimate}m`}</Text> : null}
                {game && t.status !== "done" && <Text type="supporting" weight="semibold">{`+${taskXp(t, new Date(), 0)} XP`}</Text>}
              </HStack>
            </motion.button>
          );
        })}
      </AnimatePresence>
    </VStack>
  );
}

function WeekView({ tasks }: { tasks: Task[] }) {
  const coarse = useCoarse();
  const [start, setStart] = useState(() => weekStart());
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const t0 = today();
  const on = (d: string) =>
    tasks.filter((t) => {
      const when = t.scheduled ?? t.due;
      if (t.status !== "done" && when && when < t0) return d === t0; // overdue rolls into today, once
      return when === d;
    });
  const unscheduled = tasks.filter((t) => !t.scheduled && !t.due && t.status !== "done");
  const { over, props } = useDrop((id) => A.updateTask(id, { scheduled: null }));
  return (
    <VStack gap={4}>
      <HStack gap={2} vAlign="center" wrap="wrap">
        <Heading level={2}>{`${monthName(start.slice(0, 7))} ${start.slice(0, 4)}`}</Heading>
        <Text type="supporting">{coarse ? "Long-press a card to reschedule." : "Drag a card to reschedule."} Overdue rolls into today.</Text>
        <StackItem size="fill">{null}</StackItem>
        <IconButton label="Previous week" variant="ghost" icon={<CaretLeft />} onClick={() => setStart(addDays(start, -7))} />
        <Button size="sm" label="This week" onClick={() => setStart(weekStart())} />
        <IconButton label="Next week" variant="ghost" icon={<CaretRight />} onClick={() => setStart(addDays(start, 7))} />
      </HStack>
      <Grid columns={7} gap={2} className="week">
        {days.map((d) => (
          <DayCol key={d} date={d} tasks={on(d)} />
        ))}
      </Grid>
      <VStack gap={3} padding={5} className="card drop-zone" data-over={over} {...props}>
        <HStack gap={2} vAlign="center">
          <Heading level={3}>Unscheduled</Heading>
          <Text type="supporting">{`${unscheduled.length} · drag onto a day`}</Text>
        </HStack>
        <Grid columns={{ minWidth: 200, repeat: "fill" }} gap={2}>
          {unscheduled.slice(0, 24).map((t) => (
            <TaskCard key={t.id} t={t} />
          ))}
        </Grid>
      </VStack>
    </VStack>
  );
}

/* ---------------------------------------------------------------- projects */

function ProjectsView() {
  const s = useHub();
  const router = useRouter();
  const { match } = useArea();
  const [status, setStatus] = useState<"active" | "planned" | "paused" | "done">("active");
  const list = s.projects.filter((p) => !p.archivedAt && match(p.areaId));
  const shown = list.filter((p) => p.status === status);
  const count = (st: string) => list.filter((p) => p.status === st).length;
  const create = () => {
    const p = A.addProject({ title: "New project", areaId: s.ui.area === "all" ? "let" : s.ui.area });
    router.push(`/tasks/p/${p.id}`);
  };
  return (
    <VStack gap={4}>
      <HStack gap={2} vAlign="center" hAlign="between" wrap="wrap">
        <Segmented label="Project status" size="sm" value={status} onChange={setStatus} options={(["active", "planned", "paused", "done"] as const).map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1), count: count(v) }))} />
        <Button label="New project" icon={<Plus />} onClick={create} />
      </HStack>
      {shown.length === 0 ? (
        <Empty text={`No ${status} projects.`} action="New project" onAction={create} />
      ) : (
        <Grid columns={{ minWidth: 300, repeat: "fill" }} gap={4}>
          {shown.map((p) => {
            const pr = projectProgress(p.id, s.tasks);
            const a = s.areas.find((x) => x.id === p.areaId);
            return (
              <ClickableCard key={p.id} label={p.title} href={`/tasks/p/${p.id}`} padding={0}>
                <VStack gap={0} height="100%">
                  {p.cover && <StackItem className="card-cover" style={{ background: coverCss(p.cover) }}>{null}</StackItem>}
                  <VStack gap={2} padding={5} minHeight={190}>
                    <HStack gap={2} vAlign="center">
                      <HStack style={{ color: projectColor(p) }}>
                        <IconByName name={p.icon ?? "Kanban"} weight="duotone" size={22} />
                      </HStack>
                      <Text type="supporting">{a?.name ?? ""}</Text>
                      <StackItem size="fill">{null}</StackItem>
                      {p.target && <Text type="supporting" hasTabularNumbers>{formatDateDMY(p.target)}</Text>}
                    </HStack>
                    <Heading level={3}>{p.title}</Heading>
                    <Text color="secondary" maxLines={2}>{p.outcome || "No outcome sentence yet."}</Text>
                    <StackItem size="fill">{null}</StackItem>
                    <Progress value={pr.pct} label="Project progress" />
                    <HStack gap={2} vAlign="center">
                      {pr.next ? (
                        <Text type="supporting" maxLines={1}>{`Next: ${pr.next.title}`}</Text>
                      ) : p.status === "active" ? (
                        <Badge variant="warning" icon={<Warning />} label="No next task" />
                      ) : (
                        <Text type="supporting">—</Text>
                      )}
                      <StackItem size="fill">{null}</StackItem>
                      <Text type="supporting" hasTabularNumbers>{`${Math.round(pr.pct * 100)}%`}</Text>
                    </HStack>
                  </VStack>
                </VStack>
              </ClickableCard>
            );
          })}
        </Grid>
      )}
    </VStack>
  );
}
