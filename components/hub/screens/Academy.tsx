"use client";

/**
 * Academy (§5.5): the group board is the focal point; students (payments,
 * parents), groups (members, schedule) and the curriculum board.
 * Groups and curriculum are deliberately separate: planning which lesson a
 * group does lives in the Keeds app.
 */
import { Suspense, useEffect, useMemo, useState, type ComponentProps } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "motion/react";
import { Clock, PencilSimple, Plus, X, UsersThree, DotsThree, DotsSixVertical, Circle } from "@phosphor-icons/react";
import { useHub } from "@/lib/hub/store";
import { useLive } from "@/lib/hub/live";
import * as A from "@/lib/hub/actions";
import { capacity, currentTeachingHours, DAYS, freeSeats, groupStatus, hoursAtTarget, lifecycle, members, mrr, PRICE, scheduleLabel, seatsNeeded, studentsToTarget, tenureMonths, payingStudents, CAPACITY, type Lifecycle } from "@/lib/hub/metrics";
import { studentPaymentStatus, PAYMENT_STATUS_LABEL } from "@/lib/studentStatus";
import { monthKey } from "@/lib/hub/util";
import { toast } from "@/lib/hub/fx";
import { authFetch } from "@/lib/firebase/authFetch";
import type { GroupStatus } from "@/lib/hub/types";
import type { CurriculumLevelDoc, GroupDoc } from "@/lib/types";
import { Toolbar, useShell } from "../Shell";
import { StudentBody } from "../Inspector";
import StudentSheet from "../StudentSheet";
import { Avatar, Fade, Segmented, Empty, spring, useDropdown } from "../ui";
import { Stat } from "./Finance";
import { VStack, HStack, StackItem } from "@astryxdesign/core/Layout";
import { Heading, Text } from "@astryxdesign/core/Text";
import { Card } from "@astryxdesign/core/Card";
import { ClickableCard } from "@astryxdesign/core/ClickableCard";
import { Grid } from "@astryxdesign/core/Grid";
import { Button } from "@astryxdesign/core/Button";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Badge } from "@astryxdesign/core/Badge";
import { Icon } from "@astryxdesign/core/Icon";
import { ProgressBar } from "@astryxdesign/core/ProgressBar";
import { List, ListItem } from "@astryxdesign/core/List";
import { Selector } from "@astryxdesign/core/Selector";
import { TextInput } from "@astryxdesign/core/TextInput";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { TimeInput } from "@astryxdesign/core/TimeInput";
import { ToggleButton } from "@astryxdesign/core/ToggleButton";
import { Token } from "@astryxdesign/core/Token";

type Tab = "students" | "groups" | "curriculum";
type Time = ComponentProps<typeof TimeInput>["value"];

export default function AcademyPage() {
  return (
    <Suspense>
      <Academy />
    </Suspense>
  );
}

function Academy() {
  const s = useHub();
  const live = useLive();
  const params = useSearchParams();
  const router = useRouter();
  const { mobile } = useShell();
  const tab = ((["students", "groups", "curriculum"] as const).find((t) => t === params.get("tab")) ?? (params.get("group") ? "groups" : "students")) as Tab;
  const setTab = (t: Tab) => router.replace(`/academy?tab=${t}`, { scroll: false });
  const [groupId, setGroupId] = useState<string | null>(params.get("group"));
  useEffect(() => {
    if (params.get("group")) setGroupId(params.get("group"));
  }, [params]);

  const free = freeSeats(live, s);
  const m = mrr(live, s);
  const need = studentsToTarget(m);
  const nowH = currentTeachingHours(live, s);
  const churned = live.students.filter((x) => s.studentMeta[x.id]?.churnedAt?.startsWith(monthKey())).length;
  const paying = payingStudents(live, s);
  const avgTenure = paying.length ? paying.reduce((a, x) => a + tenureMonths(x, s.studentMeta[x.id]), 0) / paying.length : 0;
  const big = (n: number | string) => <Heading level={2} type="display-2">{String(n)}</Heading>;

  return (
    <>
      <Toolbar areas={false} title="Academy">
        <Segmented label="Section" size="sm" value={tab} onChange={setTab} options={[{ value: "students", label: "Students", count: live.students.length }, { value: "groups", label: "Groups", count: live.groups.length }, { value: "curriculum", label: "Curriculum" }]} />
      </Toolbar>
      <Fade>
        <VStack gap={mobile ? 4 : 6} padding={mobile ? 4 : 8} maxWidth={1280}>
          <VStack as="section" aria-label="Capacity" gap={4}>
            <HStack gap={3} vAlign="end" wrap="wrap">
              <Heading level={1} type="display-1">Academy</Heading>
              <StackItem size="fill">{null}</StackItem>
              {big(free)}
              <Text color="secondary">{`free seats · $${free * PRICE} MRR waiting to be filled`}</Text>
            </HStack>
            <GroupBoard selected={tab === "groups" ? groupId : null} onOpen={(id) => (setGroupId(id), router.replace(`/academy?tab=groups&group=${id}`, { scroll: false }))} />
            <Grid columns={{ minWidth: 170, max: 4, repeat: "fit" }} gap={4}>
              <Stat label="Students to $1,500 target" value={big(need)} foot={`at $${PRICE}`} />
              <Stat label="Teaching hours / week" value={big(Math.round(nowH))} foot={<VStack gap={1.5}><Text type="supporting">{`of ${hoursAtTarget()}h at target`}</Text><ProgressBar label="Teaching hours" isLabelHidden value={Math.min(100, (nowH / hoursAtTarget()) * 100)} /></VStack>} />
              <Stat label="Groups needed at target" value={big(Math.ceil(1500 / PRICE / CAPACITY))} foot={`have ${live.groups.filter((g) => groupStatus(s, g.id) !== "closed").length}`} />
              <Stat label="Churn this month" value={big(churned)} foot={`avg tenure ${avgTenure.toFixed(1)} months`} />
            </Grid>
            <Text type="supporting">
              {`${free} seats left to fill. Scaling ads past ${need} enrolments needs ${Math.max(0, hoursAtTarget() - Math.round(nowH))} more teaching hours a week.`}
            </Text>
          </VStack>

          <Fade k={tab}>
            {tab === "students" && <Students />}
            {tab === "groups" && <Groups groupId={groupId ?? live.groups[0]?.id} />}
            {tab === "curriculum" && <Curriculum />}
          </Fade>
        </VStack>
      </Fade>
    </>
  );
}

/* ---------------------------------------------------------------- group board */

const LEVELS = ["Beginner", "Intermediate", "Advanced"];
const AGE_BANDS = ["7-10", "11-14"];
const WEEK = [1, 2, 3, 4, 5, 6, 0];
const STATUS_OPTIONS = [{ value: "filling", label: "Filling" }, { value: "running", label: "Running" }, { value: "closed", label: "Closed" }];

function PayBadge({ next }: { next?: string | null }) {
  const pay = studentPaymentStatus(next);
  return <Badge variant={pay === "late" ? "error" : pay === "pending" ? "warning" : pay === "up_to_date" ? "success" : "neutral"} label={PAYMENT_STATUS_LABEL[pay]} />;
}

async function setStudentGroup(id: string, classGroup: string): Promise<void> {
  const r = await authFetch(`/api/students/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ classGroup }) }).catch(() => null);
  if (!r?.ok) toast(r?.status === 401 ? "Sign in to change who’s in a group" : "That didn’t save. Try again.");
}

/**
 * The source of truth for capacity: one card per group, ordered by time. An
 * open slot is simply a group set to "filling", so there is no slot list to
 * keep in sync, and seats are always counted from real members.
 */
function GroupBoard({ selected, onOpen }: { selected: string | null; onOpen: (id: string) => void }) {
  const s = useHub();
  const live = useLive();
  const { inspect } = useShell();
  const firstClass = (id: string) => s.groupMeta[id]?.slots?.[0]?.start ?? "99";
  const shown = live.groups.filter((g) => groupStatus(s, g.id) !== "closed").sort((a, b) => firstClass(a.id).localeCompare(firstClass(b.id)) || a.name.localeCompare(b.name));
  const closed = live.groups.filter((g) => groupStatus(s, g.id) === "closed");
  const names = new Set(live.groups.map((g) => g.name.trim().toLowerCase()));
  const noGroup = live.students.filter((x) => x.status === "active" && !names.has((x.classGroup ?? "").trim().toLowerCase()));

  const addGroup = async () => {
    const letter = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").find((l) => !names.has(`group ${l.toLowerCase()}`));
    const r = await authFetch("/api/board/groups", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: `Group ${letter}` }) }).catch(() => null);
    if (!r?.ok) return toast(r?.status === 401 ? "Sign in to add a group" : "That didn’t save. Try again.");
    A.setGroupMeta((await r.json()).id, { status: "filling", capacity: CAPACITY });
  };

  return (
    <VStack gap={3}>
      <Grid columns={{ minWidth: 300, repeat: "fill" }} gap={4}>
        {shown.map((g) => (
          <GroupCard key={g.id} g={g} selected={selected === g.id} onOpen={() => onOpen(g.id)} />
        ))}
        <ClickableCard label="New group" variant="transparent" onClick={addGroup} className="add-card">
          <VStack gap={1} hAlign="center" vAlign="center" minHeight={120}>
            <Icon icon={Plus} color="secondary" />
            <Text color="secondary">New group</Text>
          </VStack>
        </ClickableCard>
      </Grid>
      {noGroup.length + closed.length > 0 && (
        <HStack gap={1.5} vAlign="center" wrap="wrap">
          {noGroup.length > 0 && <Text type="supporting">Not in a group:</Text>}
          {noGroup.map((x) => (
            <Token key={x.id} size="sm" label={x.name} onClick={() => inspect({ kind: "student", id: x.id })} />
          ))}
          {closed.length > 0 && <Text type="supporting">Closed:</Text>}
          {closed.map((g) => (
            <Token key={g.id} size="sm" color="gray" label={g.name} onClick={() => A.setGroupMeta(g.id, { status: "running" })} />
          ))}
        </HStack>
      )}
    </VStack>
  );
}

function GroupCard({ g, selected, onOpen }: { g: GroupDoc; selected: boolean; onOpen: () => void }) {
  const s = useHub();
  const live = useLive();
  const { inspect } = useShell();
  const drop = useDropdown();
  const meta = s.groupMeta[g.id] ?? {};
  const slots = meta.slots ?? [];
  const [editing, setEditing] = useState(!slots.length);
  const mem = members(g, live.students);
  const cap = capacity(s, g.id);
  const open = cap - mem.length;
  const when = scheduleLabel(slots);
  const late = mem.filter((x) => studentPaymentStatus(x.nextPayment) === "late").length;
  const first = slots[0] ?? { start: "22:00", minutes: 60 };
  const [adding, setAdding] = useState(false);
  const seatTaker = (e: React.MouseEvent) => {
    const others = live.students.filter((x) => x.status === "active" && !mem.includes(x)).sort((a, b) => Number(!!a.classGroup) - Number(!!b.classGroup) || a.name.localeCompare(b.name));
    drop(e, [{ label: "New student…", onClick: () => setAdding(true) }, { sep: true, label: "" }, ...others.map((x) => ({ label: x.name, hint: x.classGroup || "No group", onClick: () => setStudentGroup(x.id, g.name) }))]);
  };

  return (
    <Card padding={5} className="group-card" data-selected={selected}>
      <VStack gap={3}>
        <HStack gap={2} vAlign="center">
          <StackItem size="fill">
            <Button variant="ghost" label={g.name} onClick={onOpen} className="group-name" />
          </StackItem>
          <Selector label={`${g.name} status`} isLabelHidden size="sm" width={124} options={STATUS_OPTIONS} value={groupStatus(s, g.id)} onChange={(v) => v && A.setGroupMeta(g.id, { status: v as GroupStatus })} />
        </HStack>
        <HStack>
        <Button
          variant="ghost"
          size="sm"
          icon={<Clock />}
          endContent={<PencilSimple />}
          label={when || "No time set"}
          aria-expanded={editing}
          onClick={() => setEditing(!editing)}
          className={when ? undefined : "t-overdue"}
        />
        </HStack>
        {editing && (
          <VStack gap={2}>
            <HStack gap={1} wrap="wrap" role="group" aria-label="Class days">
              {WEEK.map((n) => {
                const on = slots.some((x) => x.day === n);
                return <ToggleButton key={n} size="sm" label={DAYS[n]} isPressed={on} onPressedChange={() => A.setGroupMeta(g.id, { slots: on ? slots.filter((x) => x.day !== n) : [...slots, { day: n, start: first.start, minutes: first.minutes }] })} />;
              })}
            </HStack>
            <HStack gap={2} vAlign="center">
              <TimeInput label="Start time" isLabelHidden size="sm" isDisabled={!slots.length} value={first.start as Time} onChange={(v) => v && A.setGroupMeta(g.id, { slots: slots.map((x) => ({ ...x, start: v })) })} />
              <NumberInput label="Minutes" isLabelHidden size="sm" width={110} min={15} step={15} units="min" isDisabled={!slots.length} value={first.minutes} onChange={(v) => A.setGroupMeta(g.id, { slots: slots.map((x) => ({ ...x, minutes: Number(v) || 60 })) })} />
            </HStack>
          </VStack>
        )}
        <HStack gap={2}>
          <StackItem size="fill">
            <Selector label={`${g.name} level`} isLabelHidden size="sm" width="100%" options={[{ value: "", label: "Any level" }, ...LEVELS]} value={meta.level ?? ""} onChange={(v) => A.setGroupMeta(g.id, { level: v ?? "" })} />
          </StackItem>
          <StackItem size="fill">
            <Selector label={`${g.name} age band`} isLabelHidden size="sm" width="100%" options={[{ value: "", label: "Any age" }, ...AGE_BANDS.map((x) => ({ value: x, label: `Age ${x}` }))]} value={meta.ageBand ?? ""} onChange={(v) => A.setGroupMeta(g.id, { ageBand: v ?? "" })} />
          </StackItem>
        </HStack>
        <HStack gap={1.5} vAlign="center" wrap="wrap">
          {mem.map((x) => (
            <motion.button key={x.id} layout transition={spring.ui} initial={{ scale: 0.6 }} animate={{ scale: 1 }} className="seat" title={x.name} aria-label={`${x.name}, seat options`} onClick={(e) => drop(e, [{ label: "Open student", onClick: () => inspect({ kind: "student", id: x.id }) }, { label: `Remove from ${g.name}`, danger: true, onClick: () => setStudentGroup(x.id, "") }])}>
              <Avatar name={x.name} src={x.photoUrl} />
            </motion.button>
          ))}
          {Array.from({ length: Math.max(0, open) }, (_, i) => (
            <motion.button key={i} layout transition={spring.ui} className="seat-add" aria-label={`Add a student to ${g.name}`} onClick={seatTaker}>
              <Plus size={14} />
            </motion.button>
          ))}
          <StackItem size="fill">{null}</StackItem>
          <Text type="supporting" hasTabularNumbers>{`${mem.length} /`}</Text>
          <NumberInput label={`${g.name} capacity`} isLabelHidden size="sm" width={72} min={1} value={cap} onChange={(v) => A.setGroupMeta(g.id, { capacity: Number(v) || CAPACITY })} />
        </HStack>
        <HStack gap={2} vAlign="center">
          <Badge variant={open > 0 ? "warning" : "success"} label={seatsNeeded(g, live.students, s)} />
          <StackItem size="fill">{null}</StackItem>
          <Text type="supporting" hasTabularNumbers>{`$${mem.length * PRICE}/mo${late ? ` · ${late} late` : ""}`}</Text>
        </HStack>
      </VStack>
      <StudentSheet open={adding} onClose={() => setAdding(false)} group={g.name} />
    </Card>
  );
}

/* ---------------------------------------------------------------- students */

const LC_ORDER: Lifecycle[] = ["active", "trial", "lead", "paused", "alumni", "churned"];

function Students() {
  const s = useHub();
  const live = useLive();
  const [q, setQ] = useState("");
  const [lc, setLc] = useState<Lifecycle | "all">("active");
  const list = useMemo(
    () =>
      live.students
        .map((x) => ({ x, lc: lifecycle(x, s.studentMeta[x.id]) }))
        .filter((r) => (lc === "all" || r.lc === lc) && (!q || r.x.name.toLowerCase().includes(q.toLowerCase())))
        .sort((a, b) => a.x.name.localeCompare(b.x.name)),
    [live.students, s.studentMeta, lc, q]
  );
  const [sel, setSel] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const { mobile, inspect } = useShell();
  const selected = list.find((r) => r.x.id === sel)?.x.id ?? list[0]?.x.id;
  const count = (v: Lifecycle) => live.students.filter((x) => lifecycle(x, s.studentMeta[x.id]) === v).length;

  return (
    <VStack gap={4}>
      <HStack gap={2} vAlign="center" wrap="wrap">
        <Segmented label="Lifecycle" size="sm" value={lc} onChange={setLc} options={[{ value: "all" as const, label: "All", count: live.students.length }, ...LC_ORDER.filter((v) => count(v) > 0 || v === "active").map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1), count: count(v) }))]} />
        <StackItem size="fill">{null}</StackItem>
        <TextInput label="Find a student" isLabelHidden size="sm" width={240} startIcon="search" placeholder="Find a student" value={q} onChange={setQ} />
        <Button size="sm" icon={<Plus />} label="Add student" onClick={() => setAdding(true)} />
      </HStack>
      <StudentSheet open={adding} onClose={() => setAdding(false)} />
      <Grid columns={{ minWidth: 320, max: 2, repeat: "fit" }} gap={4}>
        <Card padding={2}>
          <VStack isScrollable height={560}>
            {list.length === 0 ? (
              <Empty text="No students here." />
            ) : (
              <List aria-label="Students">
                {list.map(({ x, lc: l }) => (
                  <ListItem
                    key={x.id}
                    itemKey={x.id}
                    isSelected={x.id === selected}
                    onClick={() => (mobile ? inspect({ kind: "student", id: x.id }) : setSel(x.id))}
                    startContent={<Avatar name={x.name} src={x.photoUrl} />}
                    label={x.name}
                    description={x.classGroup || l}
                    endContent={l === "active" ? <PayBadge next={x.nextPayment} /> : <Badge label={l} />}
                  />
                ))}
              </List>
            )}
          </VStack>
        </Card>
        {!mobile && (
          <Card padding={6}>
            <VStack gap={4}>{selected ? <StudentBody id={selected} key={selected} /> : <Empty text="Pick a student." />}</VStack>
          </Card>
        )}
      </Grid>
    </VStack>
  );
}

/* ---------------------------------------------------------------- groups */

function Groups({ groupId }: { groupId?: string }) {
  const s = useHub();
  const live = useLive();
  const { inspect } = useShell();
  const g = live.groups.find((x) => x.id === groupId);
  if (!g) return <Empty text="No groups yet." />;
  const mem = members(g, live.students);
  const meta = s.groupMeta[g.id] ?? {};
  const slots = meta.slots ?? [];
  const setSlot = (i: number, patch: Partial<(typeof slots)[number]>) => A.setGroupMeta(g.id, { slots: slots.map((x, j) => (j === i ? { ...x, ...patch } : x)) });

  return (
    <Grid columns={{ minWidth: 340, max: 2, repeat: "fit" }} gap={4}>
      <Card padding={5}>
        <VStack gap={3}>
          <HStack gap={2} vAlign="center">
            <Icon icon={UsersThree} color="secondary" />
            <Heading level={2}>{g.name}</Heading>
            <StackItem size="fill">{null}</StackItem>
            <Text color="secondary" hasTabularNumbers>{`$${mem.length * PRICE}/mo`}</Text>
          </HStack>
          <Text type="label" color="secondary">{`Members · ${mem.length}/${capacity(s, g.id)}`}</Text>
          <List aria-label={`${g.name} members`}>
            {mem.map((x) => (
              <ListItem key={x.id} itemKey={x.id} onClick={() => inspect({ kind: "student", id: x.id })} startContent={<Avatar name={x.name} src={x.photoUrl} />} label={x.name} endContent={<PayBadge next={x.nextPayment} />} />
            ))}
          </List>
        </VStack>
      </Card>
      <Card padding={5}>
        <VStack gap={3}>
          <Heading level={3}>Schedule</Heading>
          {slots.map((sl, i) => (
            <HStack key={i} gap={2} vAlign="center" wrap="wrap">
              <Selector label="Day" isLabelHidden size="sm" width={96} options={DAYS.map((d, n) => ({ value: String(n), label: d }))} value={String(sl.day)} onChange={(v) => setSlot(i, { day: Number(v) })} />
              <TimeInput label="Start time" isLabelHidden size="sm" value={sl.start as Time} onChange={(v) => v && setSlot(i, { start: v })} />
              <NumberInput label="Minutes" isLabelHidden size="sm" width={110} units="min" value={sl.minutes} onChange={(v) => setSlot(i, { minutes: Number(v) })} />
              <IconButton label="Remove slot" size="sm" variant="ghost" icon={<X />} onClick={() => A.setGroupMeta(g.id, { slots: slots.filter((_, j) => j !== i) })} />
            </HStack>
          ))}
          <HStack>
            <Button size="sm" icon={<Plus />} label="Add class slot" onClick={() => A.setGroupMeta(g.id, { slots: [...slots, { day: 1, start: "17:00", minutes: 60 }] })} />
          </HStack>
        </VStack>
      </Card>
    </Grid>
  );
}

/* ---------------------------------------------------------------- curriculum */

const TINTS = ["var(--color-accent)", "var(--color-success)", "var(--color-warning)", "var(--epic)", "var(--ember)", "var(--volt)"];

async function board(path: string, method: string, body?: object): Promise<void> {
  const r = await authFetch(`/api/board/curriculum${path}`, { method, headers: { "Content-Type": "application/json" }, body: body && JSON.stringify(body) }).catch(() => null);
  if (!r?.ok) toast(r?.status === 401 ? "Sign in to edit the curriculum" : "That didn’t save. Try again.");
}

/**
 * The syllabus as an editable board, on its own: stages → levels → lessons.
 * Click any text to edit it, drag lessons between levels, drag level cards to
 * reorder them or move them to another stage. Lesson planning per group lives
 * in the Keeds app, so nothing here is tied to a group.
 */
function Curriculum() {
  const live = useLive();
  const drop = useDropdown();
  const levels = useMemo(() => [...live.curriculum].sort((a, b) => a.levelNumber - b.levelNumber), [live.curriculum]);
  const stages = [...new Set(levels.map((l) => l.stageName))];
  const [over, setOver] = useState<string | null>(null);

  const reorder = (order: { id: string; stageName: string }[]) => board("/reorder", "PATCH", { order });
  const moveLevel = (id: string, stageName: string, beforeId: string | null) => {
    const rest = levels.filter((l) => l.id !== id).map((l) => ({ id: l.id, stageName: l.stageName }));
    const at = beforeId ? rest.findIndex((l) => l.id === beforeId) : rest.map((l) => l.stageName).lastIndexOf(stageName) + 1;
    rest.splice(at < 0 ? rest.length : at, 0, { id, stageName });
    reorder(rest);
  };
  const moveLesson = (from: string, i: number, to: string, before: number | null) => {
    const src = levels.find((l) => l.id === from)!;
    const topic = src.subtopics[i];
    const srcTopics = src.subtopics.filter((_, j) => j !== i);
    const dst = from === to ? srcTopics : [...levels.find((l) => l.id === to)!.subtopics];
    const at = before == null ? dst.length : before - (from === to && before > i ? 1 : 0);
    dst.splice(at, 0, topic);
    if (from !== to) board(`/${from}`, "PATCH", { subtopics: srcTopics });
    board(`/${to}`, "PATCH", { subtopics: dst });
  };
  /** One handler for every drop: `level:<id>` cards and `lesson:<levelId>:<index>` chips. */
  const onDrop = (stageName: string, levelId: string | null, before: number | null) => (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setOver(null);
    const [kind, id, idx] = e.dataTransfer.getData("text/plain").split(":");
    if (kind === "level" && id !== levelId) moveLevel(id, stageName, levelId);
    if (kind === "lesson" && levelId) moveLesson(id, Number(idx), levelId, before);
  };
  const hover = (key: string) => (e: React.DragEvent) => (e.preventDefault(), e.stopPropagation(), setOver(key));
  const commit = (l: CurriculumLevelDoc, patch: Partial<Pick<CurriculumLevelDoc, "title" | "emoji" | "subtopics">>) => {
    if (Object.entries(patch).some(([k, v]) => JSON.stringify(v) !== JSON.stringify(l[k as keyof CurriculumLevelDoc]))) board(`/${l.id}`, "PATCH", patch);
  };
  const renameStage = (from: string) => {
    const to = prompt("Stage name", from)?.trim();
    if (to && to !== from) reorder(levels.map((l) => ({ id: l.id, stageName: l.stageName === from ? to : l.stageName })));
  };

  if (!levels.length) return <Empty text="No curriculum yet." action="Add a stage" onAction={() => board("", "POST", { stageName: "Stage 1" })} />;

  return (
    <VStack gap={6}>
      <Text color="secondary">Your syllabus. Click to edit, drag to reorder.</Text>
      {stages.map((stage, si) => {
        const tint = TINTS[si % TINTS.length];
        const own = levels.filter((l) => l.stageName === stage);
        return (
          <VStack as="section" key={stage} gap={3} onDragOver={hover("stage:" + stage)} onDrop={onDrop(stage, null, null)}>
            <HStack gap={2} vAlign="center">
              <Circle weight="fill" size={10} color={tint} />
              <Button variant="ghost" label={stage} tooltip="Rename stage" onClick={() => renameStage(stage)} />
              <Text type="supporting">{`Levels ${own[0]?.levelNumber}–${own.at(-1)?.levelNumber}`}</Text>
            </HStack>
            <Grid columns={{ minWidth: 260, repeat: "fill" }} gap={4} className="stage-grid" data-over={over === "stage:" + stage} style={{ "--tint": tint } as React.CSSProperties}>
              {own.map((l) => {
                const c = l.color ?? tint;
                return (
                  <Card
                    key={l.id}
                    padding={4}
                    className="level-card"
                    data-over={over === "level:" + l.id}
                    style={{ "--tint": c } as React.CSSProperties}
                    draggable
                    onDragStart={(e: React.DragEvent) => e.dataTransfer.setData("text/plain", `level:${l.id}`)}
                    onDragOver={hover("level:" + l.id)}
                    onDragLeave={() => setOver(null)}
                    onDrop={onDrop(stage, l.id, null)}
                  >
                    <VStack gap={2}>
                      <HStack gap={2} vAlign="center">
                        <input key={l.emoji} className="input-bare level-emoji" defaultValue={l.emoji} aria-label="Level emoji" onBlur={(e) => commit(l, { emoji: e.target.value })} />
                        <Heading level={3} type="display-3" className="level-num">{String(l.levelNumber)}</Heading>
                        <StackItem size="fill">
                          <input key={l.title} className="input-bare headline" defaultValue={l.title} aria-label="Level title" onBlur={(e) => commit(l, { title: e.target.value.trim() || l.title })} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} />
                        </StackItem>
                        <IconButton
                          label={`More for level ${l.levelNumber}`}
                          size="sm"
                          variant="ghost"
                          icon={<DotsThree />}
                          onClick={(e) =>
                            drop(e, [
                              ...stages.filter((x) => x !== stage).map((x) => ({ label: `Move to ${x}`, onClick: () => moveLevel(l.id, x, null) })),
                              { sep: true, label: "" },
                              { label: "Delete level", danger: true, onClick: () => confirm(`Delete level ${l.levelNumber} · ${l.title}?`) && board(`/${l.id}`, "DELETE") },
                            ])
                          }
                        />
                      </HStack>
                      <VStack gap={1}>
                        {l.subtopics.map((t, i) => (
                          <HStack
                            key={`${t}-${i}`}
                            gap={1.5}
                            vAlign="center"
                            className="lesson-chip"
                            data-over={over === `lesson:${l.id}:${i}`}
                            draggable
                            onDragStart={(e) => (e.stopPropagation(), e.dataTransfer.setData("text/plain", `lesson:${l.id}:${i}`))}
                            onDragOver={hover(`lesson:${l.id}:${i}`)}
                            onDrop={onDrop(stage, l.id, i)}
                          >
                            <Icon icon={DotsSixVertical} size="xsm" color="secondary" />
                            <StackItem size="fill">
                              <input className="input-bare callout" defaultValue={t} aria-label="Lesson" onBlur={(e) => commit(l, { subtopics: l.subtopics.map((x, j) => (j === i ? e.target.value.trim() || x : x)) })} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} />
                            </StackItem>
                            <IconButton label={`Remove ${t}`} size="sm" variant="ghost" icon={<X />} onClick={() => commit(l, { subtopics: l.subtopics.filter((_, j) => j !== i) })} />
                          </HStack>
                        ))}
                        <input
                          className="input-bare callout lesson-add"
                          placeholder="+ Add a lesson"
                          aria-label={`Add a lesson to level ${l.levelNumber}`}
                          onKeyDown={(e) => {
                            const v = e.currentTarget.value.trim();
                            if (e.key === "Enter" && v) {
                              commit(l, { subtopics: [...l.subtopics, v] });
                              e.currentTarget.value = "";
                            }
                          }}
                        />
                      </VStack>
                    </VStack>
                  </Card>
                );
              })}
              <ClickableCard label="Add level" variant="transparent" className="add-card" onClick={() => board("", "POST", { stageName: stage })}>
                <VStack gap={1} hAlign="center" vAlign="center" minHeight={120}>
                  <Icon icon={Plus} color="secondary" />
                  <Text color="secondary">Add level</Text>
                </VStack>
              </ClickableCard>
            </Grid>
          </VStack>
        );
      })}
      <HStack>
        <Button
          icon={<Plus />}
          label="Add stage"
          onClick={() => {
            const name = prompt("New stage name")?.trim();
            if (name) board("", "POST", { stageName: name });
          }}
        />
      </HStack>
    </VStack>
  );
}
