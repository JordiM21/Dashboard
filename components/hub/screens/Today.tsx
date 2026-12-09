"use client";

/** Today (Feature Spec §5.1): answers "what do I do now". Built on Astryx. */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import NextLink from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { CheckCircle, Target, UsersThree, Warning, CurrencyDollar, Tray, Kanban, Hourglass, CalendarHeart, CalendarCheck, Lightning, Sparkle, Skull, Circle } from "@phosphor-icons/react";
import { VStack, HStack, StackItem } from "@astryxdesign/core/Layout";
import { Heading, Text } from "@astryxdesign/core/Text";
import { Card } from "@astryxdesign/core/Card";
import { Grid } from "@astryxdesign/core/Grid";
import { Button } from "@astryxdesign/core/Button";
import { Badge } from "@astryxdesign/core/Badge";
import { Icon } from "@astryxdesign/core/Icon";
import { Divider } from "@astryxdesign/core/Divider";
import { ProgressBar } from "@astryxdesign/core/ProgressBar";
import { List, ListItem } from "@astryxdesign/core/List";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { useHub } from "@/lib/hub/store";
import { useLive } from "@/lib/hub/live";
import * as A from "@/lib/hub/actions";
import { isFocus, levelFromXp, taskXp, xpByArea, XP } from "@/lib/hub/game";
import { classesOn, dueSoon, goalProgress, members, projectProgress, receivables, weekDamage } from "@/lib/hub/metrics";
import { addDays, dayOf, daysBetween, greeting, isEvening, money, relDay, today, hhmm, formatDateDMY } from "@/lib/hub/util";
import { Toolbar, useArea, useShell } from "../Shell";
import TaskRow, { rowMotion } from "../TaskRow";
import { BossHp, PhaseBanner } from "../game";
import { Fade, Money } from "../ui";
import { presetOf, useLook } from "@/lib/hub/look";
import { DayCol } from "./Tasks";

type Tasks = ReturnType<typeof useHub>["tasks"];

export default function Today() {
  const s = useHub();
  const live = useLive();
  const { match, area } = useArea();
  const t0 = today();
  const mrrGoal = s.goals.find((g) => g.metric === "mrr" && g.pinned && !g.archivedAt) ?? s.goals.find((g) => g.metric === "mrr" && !g.archivedAt);
  // The MRR boss belongs to its area; any other area gets its own card instead of LET's bar.
  const boss = mrrGoal && match(mrrGoal.areaId) ? goalProgress(mrrGoal, s, live) : null;
  const areaObj = area === "all" ? undefined : s.areas.find((a) => a.id === area);
  const game = s.settings.game !== "off";
  const alerts = useAlerts();
  const { mobile } = useShell();

  const focusOpen = useMemo(
    () => s.tasks.filter((t) => isFocus(t, t0) && match(t.areaId)).sort((a, b) => a.priority - b.priority || (a.due ?? "9").localeCompare(b.due ?? "9")),
    [s.tasks, t0, match]
  );

  return (
    <>
      <Toolbar title="Today">
        <Text type="supporting" hasTabularNumbers>{formatDateDMY(t0)}</Text>
      </Toolbar>
      <Fade>
        <VStack gap={mobile ? 4 : 6} padding={mobile ? 4 : 8} maxWidth={1280}>
          <VStack gap={1}>
            <Heading level={1} type="display-2">
              {greeting()}, {s.settings.ownerName}
            </Heading>
            {!boss && areaObj && <AreaLine areaId={areaObj.id} />}
            {boss && (
              <Text color="secondary">
                {boss.defeated
                  ? "MRR goal reached. Time to pick the next one."
                  : game
                    ? `$${money(boss.gap)} left to defeat the MRR boss · ${Math.round(boss.pct * 100)}% of the way`
                    : `$${money(boss.gap)} to the $${money(boss.target)} MRR goal`}
              </Text>
            )}
          </VStack>

          <Grid columns={{ minWidth: 340, max: 2, repeat: "fit" }} gap={4}>
            <NextUp focus={focusOpen} />
            {mrrGoal && boss ? <BossCard title={mrrGoal.title} p={boss} damage={weekDamage(live, s)} /> : areaObj ? <AreaCard areaId={areaObj.id} /> : null}
          </Grid>

          <Grid columns={{ minWidth: 340, max: 2, repeat: "fit" }} gap={4}>
            <Quests focus={focusOpen} />
            {alerts.length > 0 && <Alerts alerts={alerts} />}
          </Grid>

          <TodayClasses />
          <ThisWeek />
        </VStack>
      </Fade>
    </>
  );
}

/* ---------------------------------------------------------------- hero */

function NextUp({ focus }: { focus: Tasks }) {
  const s = useHub();
  const live = useLive();
  const { planDay, inspect } = useShell();
  const nowMin = useNowMin(30000);
  const look = useLook();
  const cls = classesOn(today(), live, s).find((c) => c.endMin > nowMin && c.startMin - nowMin <= 120);
  const top = focus[0];
  const game = s.settings.game !== "off";

  let kicker: string, title: ReactNode, meta: string, actions: ReactNode;
  if (cls) {
    const seats = members(cls.group, live.students).length;
    kicker = cls.startMin <= nowMin ? "Class in progress" : `Next class · in ${cls.startMin - nowMin} min`;
    title = cls.group.name;
    meta = `${cls.slot.start}–${hhmm(new Date(0, 0, 0, 0, cls.endMin))} · ${seats} student${seats === 1 ? "" : "s"}`;
    actions = <Button label="Open group" variant="primary" icon={<UsersThree weight="bold" />} href={`/academy?tab=groups&group=${cls.group.id}`} as={NextLink} />;
  } else if (top) {
    const area = s.areas.find((a) => a.id === top.areaId);
    const project = s.projects.find((p) => p.id === top.projectId);
    kicker = `Next up · P${top.priority}${top.due && top.due < today() ? " · overdue" : ""}`;
    title = top.title;
    meta = [area?.name, project?.title, top.estimate ? `${top.estimate} min` : "", top.checklist.length ? `${top.checklist.filter((c) => c.done).length}/${top.checklist.length} steps` : ""].filter(Boolean).join(" · ");
    actions = (
      <>
        <Button label="Complete" variant="primary" icon={<CheckCircle weight="bold" />} onClick={(e) => A.completeTask(top.id, { x: e.clientX, y: e.clientY })} />
        <Button label="Open" variant="secondary" onClick={() => inspect({ kind: "task", id: top.id })} />
        {game && <Badge variant="green" label={`+${taskXp(top, new Date(), 0)} XP`} />}
      </>
    );
  } else {
    const planned = !!s.game.dayPlans[today()];
    kicker = "Next up";
    title = planned ? "Focus list clear." : "Nothing planned yet.";
    meta = planned ? "Pull something from Next, or call it a day." : "Pick up to 7 tasks. Best done the night before, it’s worth +30 XP.";
    actions = <Button label="Plan my day" variant="primary" icon={<CalendarCheck weight="bold" />} onClick={planDay} />;
  }

  return (
    <Card variant={presetOf(look).card} padding={6} minHeight={220}>
      <VStack gap={2} height="100%">
        <Text type="label" color="accent">
          {kicker}
        </Text>
        <Heading level={2} type="display-2" maxLines={3}>
          {title}
        </Heading>
        <Text color="secondary">{meta}</Text>
        <StackItem size="fill">{null}</StackItem>
        <HStack gap={2} vAlign="center" wrap="wrap">
          {actions}
        </HStack>
      </VStack>
    </Card>
  );
}

/* ---------------------------------------------------------------- MRR goal */

export function BossCard({ title, p, damage, large }: { title: string; p: ReturnType<typeof goalProgress>; damage: number; large?: boolean }) {
  const game = useHub().settings.game !== "off";
  return (
    <Card padding={large ? 6 : 5} minHeight={220}>
      <VStack gap={3}>
        <HStack gap={2} vAlign="center" hAlign="between">
          <HStack gap={1.5} vAlign="center">
            {game && <Icon icon={Skull} color="purple" size="sm" />}
            <Text type="label" color="secondary">
              {game ? "Boss" : "Pinned goal"}
            </Text>
          </HStack>
          {game && <PhaseBanner pct={p.pct} />}
        </HStack>
        <Heading level={3}>{title}</Heading>
        <HStack gap={2} vAlign="end">
          <Money value={p.value} id="mrr" className={large ? "display-xl" : "display-l"} />
          <Text color="secondary">/ ${money(p.target)} MRR</Text>
        </HStack>
        {game ? <BossHp pct={p.pct} label={`${Math.round(p.pct * 100)}% of the way`} /> : <ProgressBar label="MRR progress" isLabelHidden value={p.pct * 100} />}
        <HStack gap={2} vAlign="center" wrap="wrap">
          <Text weight="semibold">${money(p.gap)}</Text>
          <Text color="secondary">MRR to go</Text>
          {damage > 0 && game && <Badge variant="purple" label={`+$${damage} MRR this week`} />}
        </HStack>
        {p.pace && <Text type="supporting">{p.pace}</Text>}
      </VStack>
    </Card>
  );
}

/* ---------------------------------------------------------------- quests */

function Quests({ focus }: { focus: Tasks }) {
  const s = useHub();
  const { match } = useArea();
  const { planDay } = useShell();
  const [all, setAll] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const t0 = today();
  const doneToday = s.tasks.filter((t) => dayOf(t.completedAt) === t0 && ((t.scheduled ?? "9") <= t0 || (t.due ?? "9") <= t0) && match(t.areaId));
  const shown = all ? focus : focus.slice(0, 7);
  const total = focus.length + doneToday.length;
  const xpLeft = focus.reduce((a, t) => a + taskXp(t, new Date(), 0), 0);
  const review = s.reviews.at(-1);
  const weekly = (review?.priorities ?? []).map((id) => s.tasks.find((t) => t.id === id)).filter((t) => t && match(t.areaId)) as Tasks;
  // Below the daily list: only what's still ahead. Today's are listed above, finished ones are in the Dock.
  const weeklyNext = weekly.filter((t) => !t.archivedAt && !["done", "dropped"].includes(t.status) && !isFocus(t, t0));
  const weeklyToday = weekly.filter((t) => isFocus(t, t0)).length;
  const game = s.settings.game !== "off";
  const planned = !!s.game.dayPlans[t0];
  const evening = isEvening();
  const tmrPlanned = !!s.game.dayPlans[addDays(t0, 1)];
  const planLabel = evening ? (tmrPlanned ? "Edit tomorrow" : "Plan tomorrow") : planned ? "Re-plan" : "Plan my day";
  const planXp = game && ((evening && !tmrPlanned) || (!evening && !planned && new Date().getHours() < 11));

  return (
    <Card padding={5}>
      <VStack gap={3}>
        <HStack gap={2} vAlign="center" wrap="wrap">
          {game && <Icon icon={Sparkle} color="secondary" size="sm" />}
          <Heading level={3}>{game ? "Daily quests" : "Focus"}</Heading>
          <Badge label={`${doneToday.length}/${total}`} />
          {game && xpLeft > 0 && <Text type="supporting">{xpLeft} XP on the table</Text>}
          <StackItem size="fill">{null}</StackItem>
          {tmrPlanned && <Badge variant="success" label="Tomorrow planned" />}
          <Button label={planLabel} size="sm" icon={<CalendarCheck />} endContent={planXp ? <Badge variant="green" label={`+${XP.plan}`} /> : undefined} onClick={planDay} />
        </HStack>
        <ProgressBar label="Quests done" isLabelHidden value={total ? (doneToday.length / total) * 100 : 0} variant={doneToday.length && game ? "success" : "accent"} />
        <VStack gap={0}>
          <AnimatePresence initial={false}>
            {shown.map((t) => (
              <motion.div key={t.id} {...rowMotion}>
                <TaskRow t={t} />
              </motion.div>
            ))}
          </AnimatePresence>
          {focus.length === 0 && <EmptyState isCompact title={doneToday.length ? "Every quest done." : "No focus tasks yet."} description={doneToday.length ? "That counts." : "Plan the day to fill this list."} />}
        </VStack>
        <HStack gap={2}>
          {focus.length > 7 && <Button label={all ? "Show less" : `+${focus.length - 7} more`} size="sm" variant="ghost" onClick={() => setAll(!all)} />}
          {doneToday.length > 0 && <Button label={showDone ? "Hide done" : `${doneToday.length} done today`} size="sm" variant="ghost" onClick={() => setShowDone(!showDone)} />}
        </HStack>
        {showDone && doneToday.map((t) => <TaskRow key={t.id} t={t} compact />)}
        {weeklyNext.length > 0 && (
          <>
            <Divider />
            <HStack gap={2} vAlign="center" wrap="wrap">
              <Icon icon={Lightning} color="secondary" size="sm" />
              <Text type="label">{game ? "Weekly quests" : "This week’s priorities"}</Text>
              <Text type="supporting">
                {weekly.filter((t) => t.status === "done").length}/{weekly.length} done{weeklyToday > 0 ? ` · ${weeklyToday} in today’s list` : ""}
              </Text>
              {game && <Badge variant="green" label={`+${XP.priority} each`} />}
            </HStack>
            {weeklyNext.map((t) => (
              <TaskRow key={t.id} t={t} compact />
            ))}
          </>
        )}
      </VStack>
    </Card>
  );
}

/* ---------------------------------------------------------------- alerts */

interface Alert {
  id: string;
  icon: typeof Warning;
  label: string;
  detail: string;
  tone: "error" | "warning" | "secondary";
  action?: { label: string; run: () => void };
}

function useAlerts(): Alert[] {
  const s = useHub();
  const live = useLive();
  const { inspect } = useShell();
  const { match } = useArea();
  const router = useRouter();
  return useMemo(() => {
    const out: Alert[] = [];
    const t0 = today();
    if (match("let")) {
      for (const r of receivables(live, s))
        out.push({ id: "rec" + r.student.id, icon: CurrencyDollar, tone: r.status === "late" ? "error" : "warning", label: r.student.name, detail: `$${r.amount} · ${r.days} day${r.days === 1 ? "" : "s"} overdue`, action: { label: "Open", run: () => inspect({ kind: "student", id: r.student.id }) } });
      for (const st of dueSoon(live, s))
        out.push({ id: "due" + st.id, icon: CurrencyDollar, tone: "secondary", label: st.name, detail: `Payment due ${relDay(st.nextPayment!).toLowerCase()}`, action: { label: "Open", run: () => inspect({ kind: "student", id: st.id }) } });
    }
    const inbox = s.tasks.filter((t) => t.status === "inbox" && !t.archivedAt).length;
    if (inbox > 10) out.push({ id: "inbox", icon: Tray, tone: "secondary", label: `Inbox at ${inbox}`, detail: "Triage before it buries you", action: { label: "Triage", run: () => router.push("/inbox") } });
    for (const p of s.projects.filter((p) => p.status === "active" && !p.archivedAt && match(p.areaId)))
      if (!s.tasks.some((t) => t.projectId === p.id && !t.archivedAt && !["done", "dropped"].includes(t.status)))
        out.push({ id: "proj" + p.id, icon: Kanban, tone: "warning", label: p.title, detail: "Active with no next task", action: { label: "Open", run: () => router.push(`/tasks/p/${p.id}`) } });
    for (const t of s.tasks.filter((t) => t.status === "waiting" && t.followUp && t.followUp <= t0 && !t.archivedAt && match(t.areaId)))
      out.push({ id: "wait" + t.id, icon: Hourglass, tone: "secondary", label: t.waitingOn || t.title, detail: "Follow up", action: { label: "Open", run: () => inspect({ kind: "task", id: t.id }) } });
    const dates = s.collections.find((c) => c.name === "Important dates");
    for (const i of s.items.filter((i) => i.collectionId === dates?.id && !i.archivedAt)) {
      const d = i.values.date as string | undefined;
      if (!d || !match(dates?.areaId)) continue;
      const thisYear = `${t0.slice(0, 4)}${d.slice(4)}`;
      const next = thisYear >= t0 ? thisYear : `${Number(t0.slice(0, 4)) + 1}${d.slice(4)}`;
      const left = daysBetween(t0, next);
      if (left <= Number(i.values.remind ?? 7)) out.push({ id: "date" + i.id, icon: CalendarHeart, tone: "secondary", label: i.title, detail: left === 0 ? "Today" : `In ${left} days`, action: { label: "Open", run: () => inspect({ kind: "item", id: i.id }) } });
    }
    return out;
  }, [s, live, match, inspect, router]);
}

/** Hidden when empty, never "no alerts". */
function Alerts({ alerts }: { alerts: Alert[] }) {
  return (
    <Card padding={5}>
      <VStack gap={2}>
        <HStack gap={2} vAlign="center">
          <Icon icon={Warning} color="warning" size="sm" />
          <Heading level={3}>Needs action</Heading>
          <Badge variant="warning" label={String(alerts.length)} />
        </HStack>
        <List density="compact" hasDividers edge="outset">
          {alerts.map((a) => (
            <ListItem
              key={a.id}
              itemKey={a.id}
              startContent={<Icon icon={a.icon} color={a.tone} size="sm" />}
              label={a.label}
              description={a.detail}
              endContent={a.action && <Button label={a.action.label} size="sm" variant="ghost" onClick={a.action.run} />}
            />
          ))}
        </List>
      </VStack>
    </Card>
  );
}

/* ---------------------------------------------------------------- area */

const openTasks = (s: ReturnType<typeof useHub>, match: (id: string) => boolean) =>
  s.tasks.filter((t) => !t.archivedAt && !["done", "dropped", "inbox"].includes(t.status) && match(t.areaId));

/** Header line for an area without the MRR goal: what's coming up there. */
function AreaLine({ areaId }: { areaId: string }) {
  const s = useHub();
  const t0 = today();
  const end = addDays(t0, 6);
  const open = openTasks(s, (id) => id === areaId);
  const week = open.filter((t) => (t.scheduled ?? t.due ?? "9") <= end).length;
  const overdue = open.filter((t) => t.due && t.due < t0).length;
  return (
    <Text color="secondary">
      {week} planned in the next 7 days · {open.length} open{overdue ? ` · ${overdue} overdue` : ""}
    </Text>
  );
}

/** Side card for a single area: its goal (or a nudge to set one) and its active projects. */
function AreaCard({ areaId }: { areaId: string }) {
  const s = useHub();
  const live = useLive();
  const { inspect } = useShell();
  const a = s.areas.find((x) => x.id === areaId);
  const game = s.settings.game !== "off";
  const lvl = levelFromXp(xpByArea(s.game.xp)[areaId] ?? 0);
  const goals = s.goals.filter((g) => g.areaId === areaId && !g.archivedAt && g.horizon !== "someday");
  const goal = goals.find((g) => g.pinned) ?? goals[0];
  const p = goal ? goalProgress(goal, s, live) : null;
  const projects = s.projects.filter((x) => x.areaId === areaId && x.status === "active" && !x.archivedAt).slice(0, 3);
  const fmt = (n: number) => (goal?.unit === "$" ? `$${money(n)}` : money(n));
  return (
    <Card padding={5} minHeight={220}>
      <VStack gap={3}>
        <HStack gap={2} vAlign="center" hAlign="between">
          <HStack gap={1.5} vAlign="center">
            <Circle weight="fill" color={a?.color} size={10} />
            <Text type="label" color="secondary">
              {a?.name}
            </Text>
          </HStack>
          {game && <Badge label={`Lv ${lvl.level}`} />}
        </HStack>
        {goal && p ? (
          <VStack gap={2}>
            <Heading level={3}>{goal.title}</Heading>
            <HStack gap={2} vAlign="end">
              <Heading level={2} type="display-3">
                {fmt(p.value)}
              </Heading>
              <Text color="secondary">
                / {fmt(p.target)} {goal.unit !== "$" ? goal.unit : ""}
              </Text>
            </HStack>
            <ProgressBar label="Goal progress" isLabelHidden value={p.pct * 100} />
            {p.pace && <Text type="supporting">{p.pace}</Text>}
            <HStack>
              <Button label="Open goal" size="sm" variant="ghost" onClick={() => inspect({ kind: "goal", id: goal.id })} />
            </HStack>
          </VStack>
        ) : (
          <EmptyState
            isCompact
            title="No goal here yet"
            description={`Give ${a?.name} something to aim at and it shows up here.`}
            actions={<Button label="Set a goal" size="sm" icon={<Target />} onClick={() => inspect({ kind: "goal", id: A.addGoal({ title: "New goal", areaId, horizon: "quarter" }).id })} />}
          />
        )}
        {projects.length > 0 && (
          <>
            <Divider />
            <Text type="label" color="secondary">
              Active projects
            </Text>
            <List density="compact" edge="outset">
              {projects.map((pr) => {
                const pp = projectProgress(pr.id, s.tasks);
                return (
                  <ListItem
                    key={pr.id}
                    href={`/tasks/p/${pr.id}`}
                    label={pr.title}
                    description={<ProgressBar label={`${pr.title} progress`} isLabelHidden value={pp.pct * 100} />}
                    endContent={<Text type="supporting" hasTabularNumbers>{`${pp.done}/${pp.total}`}</Text>}
                  />
                );
              })}
            </List>
          </>
        )}
      </VStack>
    </Card>
  );
}

/* ---------------------------------------------------------------- today's classes */

function useNowMin(every: number) {
  const read = () => new Date().getHours() * 60 + new Date().getMinutes();
  const [m, setM] = useState(read);
  useEffect(() => {
    const i = setInterval(() => setM(read()), every);
    return () => clearInterval(i);
  }, [every]);
  return m;
}

/** Today's classes as a list: past ones faded, the live one marked. */
function TodayClasses() {
  const s = useHub();
  const live = useLive();
  const { match } = useArea();
  const classes = match("let") ? classesOn(today(), live, s) : [];
  const nowMin = useNowMin(60000);
  if (classes.length === 0) return null;

  return (
    <Card padding={5}>
      <VStack gap={2}>
        <HStack gap={2} vAlign="center">
          <Heading level={3}>Today’s classes</Heading>
          <Badge label={String(classes.length)} />
        </HStack>
        <List density="compact" hasDividers edge="outset">
          {classes.map((c) => {
            const seats = members(c.group, live.students).length;
            const state = c.endMin <= nowMin ? "done" : c.startMin <= nowMin ? "live" : "next";
            return (
              <ListItem
                key={c.group.id + c.startMin}
                href={`/academy?tab=groups&group=${c.group.id}`}
                isDisabled={false}
                startContent={<Text hasTabularNumbers weight="semibold" color={state === "done" ? "disabled" : "primary"}>{c.slot.start}</Text>}
                label={c.group.name}
                description={`${c.slot.minutes} min · ${seats} student${seats === 1 ? "" : "s"}`}
                endContent={state === "live" ? <Badge variant="success" label="Now" /> : state === "done" ? <Badge label="Done" /> : <Badge variant="purple" label={`in ${c.startMin - nowMin >= 60 ? `${Math.floor((c.startMin - nowMin) / 60)} h` : `${c.startMin - nowMin} min`}`} />}
              />
            );
          })}
        </List>
      </VStack>
    </Card>
  );
}

/* ---------------------------------------------------------------- next 7 days */

/** Next 7 days of tasks for the selected area (drag to reschedule). */
function ThisWeek() {
  const s = useHub();
  const router = useRouter();
  const { match } = useArea();
  const t0 = today();
  const open = openTasks(s, match);
  const days = Array.from({ length: 7 }, (_, i) => addDays(t0, i));
  const on = (d: string) =>
    open.filter((t) => {
      const when = t.scheduled ?? t.due;
      if (when && when < t0) return d === t0; // overdue rolls into today, same as the Week view
      return when === d;
    });
  const planned = open.filter((t) => (t.scheduled ?? t.due ?? "9") <= days[6]).length;
  const unscheduled = open.filter((t) => !t.scheduled && !t.due).length;

  return (
    <Card padding={5}>
      <VStack gap={3}>
        <HStack gap={2} vAlign="center" wrap="wrap">
          <Heading level={3}>Next 7 days</Heading>
          <Text type="supporting">
            {planned} task{planned === 1 ? "" : "s"}
          </Text>
          <StackItem size="fill">{null}</StackItem>
          {unscheduled > 0 && (
            <Button
              label={`${unscheduled} unscheduled · plan the week`}
              size="sm"
              onClick={() => {
                A.setUi({ taskView: "week" });
                router.push("/tasks");
              }}
            />
          )}
        </HStack>
        {/* ponytail: DayCol (drag-to-reschedule) is shared with Tasks and moves to Astryx with it. */}
        <Grid columns={7} gap={2} className="week week-compact">
          {days.map((d) => (
            <DayCol key={d} date={d} tasks={on(d)} />
          ))}
        </Grid>
      </VStack>
    </Card>
  );
}
