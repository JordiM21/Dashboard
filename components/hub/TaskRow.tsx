"use client";

/** Task row (§7) with the signature completion moment (§9.1). */
import { useRef, useState, type CSSProperties } from "react";
import { motion, useMotionValue, useTransform } from "motion/react";
import { DotsSixVertical, CalendarBlank, Archive, Hourglass, ListChecks, Repeat, CheckCircle } from "@phosphor-icons/react";
import { useHub } from "@/lib/hub/store";
import * as A from "@/lib/hub/actions";
import { taskXp } from "@/lib/hub/game";
import { addDays, relDay, today, weekStart } from "@/lib/hub/util";
import type { Area, Project, Task } from "@/lib/hub/types";
import { AreaDot, Check, useCoarse, useLongPress, useMenu } from "./ui";
import { sfx } from "@/lib/hub/sound";
import { toast } from "@/lib/hub/fx";
import { useShell } from "./Shell";

export const rowMotion = {
  layout: true,
  initial: { opacity: 0, height: 0 },
  animate: { opacity: 1, height: "auto" },
  exit: { opacity: 0, height: 0, transition: { delay: 0.4, duration: 0.2, ease: [0.4, 0, 1, 1] } },
  transition: { type: "spring", stiffness: 500, damping: 40 },
} as const;

export function useTaskMenu() {
  const s = useHub();
  const menu = useMenu();
  return (e: { clientX: number; clientY: number; preventDefault?: () => void }, t: Task) =>
    menu({ clientX: e.clientX, clientY: e.clientY, preventDefault: () => e.preventDefault?.() }, [
      { label: t.status === "done" ? "Reopen" : "Complete", onClick: () => (t.status === "done" ? A.reopenTask(t.id) : A.completeTask(t.id, { x: e.clientX, y: e.clientY })) },
      { sep: true, label: "" },
      { label: "Do today", hint: relDay(today()), onClick: () => A.updateTask(t.id, { scheduled: today(), status: t.status === "inbox" ? "next" : t.status }) },
      { label: "Tomorrow", onClick: () => A.updateTask(t.id, { scheduled: addDays(today(), 1), status: t.status === "inbox" ? "next" : t.status }) },
      { label: "Next week", onClick: () => A.updateTask(t.id, { scheduled: addDays(weekStart(), 7), status: t.status === "inbox" ? "next" : t.status }) },
      { sep: true, label: "" },
      // Board columns as menu items — touch screens can't drag between columns.
      ...(["next", "doing", "waiting"] as const).filter((st) => st !== t.status).map((st) => ({ label: `Move to ${st[0].toUpperCase() + st.slice(1)}`, onClick: () => A.updateTask(t.id, { status: st, completedAt: null }) })),
      { sep: true, label: "" },
      ...([1, 2, 3] as const).map((p) => ({ label: `Priority P${p}`, hint: t.priority === p ? "✓" : `!${p}`, onClick: () => A.updateTask(t.id, { priority: p }) })),
      { sep: true, label: "" },
      ...s.areas.filter((a) => a.id !== t.areaId).map((a) => ({ label: `Move to ${a.name}`, onClick: () => A.updateTask(t.id, { areaId: a.id, status: t.status === "inbox" ? "next" : t.status }) })),
      { sep: true, label: "" },
      { label: "Archive", danger: true, onClick: () => A.archive("tasks", t.id, "Task archived") },
    ]);
}

/** A project's colour: the one picked, else a stable one derived from its id. */
export function projectColor(p: Pick<Project, "id" | "color">): string {
  if (p.color) return p.color;
  let h = 0;
  for (const c of p.id) h = (h * 31 + c.charCodeAt(0)) % 360;
  return `hsl(${h} 65% 62%)`;
}

/** A task's colour everywhere it's drawn: its project's, else its area's. */
export function taskColor(s: { projects: Project[]; areas: Area[] }, t: Task): string | undefined {
  const p = t.projectId ? s.projects.find((x) => x.id === t.projectId) : undefined;
  return p ? projectColor(p) : s.areas.find((a) => a.id === t.areaId)?.color;
}

export default function TaskRow({ t, selected, showProject = true, draggable, compact }: { t: Task; selected?: boolean; showProject?: boolean; draggable?: boolean; compact?: boolean }) {
  const s = useHub();
  const { inspect, rec } = useShell();
  const openMenu = useTaskMenu();
  const [pending, setPending] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const area = s.areas.find((a) => a.id === t.areaId);
  const project = showProject && t.projectId ? s.projects.find((p) => p.id === t.projectId) : undefined;
  const done = t.status === "done" || pending;
  const overdue = !done && t.due != null && t.due < today();
  const date = t.due ?? t.scheduled;
  const xp = s.settings.game !== "off" && !done ? taskXp(t, new Date(), 0) : 0;
  const coarse = useCoarse();
  const longPress = useLongPress((pt) => {
    sfx.open();
    openMenu(pt, t);
  });

  const toggle = (e: React.MouseEvent) => {
    if (t.status === "done") return A.reopenTask(t.id);
    if (pending) {
      clearTimeout(timer.current);
      return setPending(false);
    }
    setPending(true);
    const from = { x: e.clientX, y: e.clientY };
    timer.current = setTimeout(() => {
      setPending(false);
      A.completeTask(t.id, from);
    }, 220);
  };

  const row = (
    <div
      className="task-row"
      data-done={done}
      data-selected={selected || rec?.id === t.id}
      onContextMenu={(e) => openMenu(e, t)}
      {...longPress}
      draggable={draggable}
      onDragStart={(e) => e.dataTransfer.setData("text/plain", t.id)}
      style={{ "--tc": taskColor(s, t), ...(compact ? { minHeight: 36 } : {}) } as CSSProperties}
    >
      {draggable && (
        <span className="grip" aria-hidden>
          <DotsSixVertical size={14} />
        </span>
      )}
      <Check checked={done} priority={t.priority} label={`Complete ${t.title}`} onChange={toggle} />
      <button className="t-title truncate" onClick={() => inspect({ kind: "task", id: t.id })}>
        <motion.span animate={{ opacity: done ? 0.55 : 1 }} transition={{ duration: 0.12 }}>
          {t.title}
        </motion.span>
      </button>
      <span className="t-actions">
        <button className="icon-btn" style={{ width: 26, height: 26 }} title="Do today" aria-label="Do today" onClick={() => A.updateTask(t.id, { scheduled: today(), status: t.status === "inbox" ? "next" : t.status })}>
          <CalendarBlank size={15} />
        </button>
        <button className="icon-btn" style={{ width: 26, height: 26 }} title="Archive" aria-label="Archive" onClick={() => A.archive("tasks", t.id, "Task archived")}>
          <Archive size={15} />
        </button>
      </span>
      {t.status === "waiting" && (
        <span className="chip warning" title={t.followUp ? `Follow up ${relDay(t.followUp)}` : undefined}>
          <Hourglass size={12} /> {t.waitingOn || "Waiting"}
        </span>
      )}
      {t.checklist.length > 0 && (
        <span className="caption faint row" style={{ gap: 3 }}>
          <ListChecks size={14} />
          {t.checklist.filter((c) => c.done).length}/{t.checklist.length}
        </span>
      )}
      {t.recurrence && <Repeat size={14} className="faint" aria-label="Repeats" />}
      {project && (
        <span className="caption muted truncate" style={{ maxWidth: 160 }}>
          <span className="dot" style={{ "--c": projectColor(project), marginRight: 4 } as CSSProperties} /> {project.title}
        </span>
      )}
      {date && (
        <span className="caption" style={{ color: overdue ? "var(--danger-ink)" : "var(--text-2)" }}>
          {relDay(date)}
        </span>
      )}
      {t.estimate ? <span className="caption faint">{t.estimate}m</span> : null}
      {xp > 0 && <span className="xp-ghost">+{xp}</span>}
      <span style={{ "--c": area?.color } as CSSProperties}>
        <AreaDot area={area} />
      </span>
    </div>
  );

  if (!coarse || t.status === "done") return row;
  return <SwipeRow t={t}>{row}</SwipeRow>;
}

/**
 * Swipe right to complete, left to do it today (or tomorrow, if it's
 * already today) — the Mail/Reminders gesture. A soft tick marks the
 * moment the swipe will commit.
 */
function SwipeRow({ t, children }: { t: Task; children: React.ReactNode }) {
  const x = useMotionValue(0);
  const bg = useTransform(x, [-120, -1, 0, 1, 120], ["#5E5CE6", "#5E5CE6", "rgba(0,0,0,0)", "#30C48D", "#30C48D"]);
  const left = useTransform(x, [0, 60, 100], [0, 0.6, 1]);
  const right = useTransform(x, [-100, -60, 0], [1, 0.6, 0]);
  const armed = useRef(0);
  const later = t.scheduled === today() ? addDays(today(), 1) : today();
  return (
    <div className="swipe">
      <motion.div className="swipe-bg" style={{ background: bg }} aria-hidden>
        <motion.span style={{ opacity: left }}>
          <CheckCircle size={18} weight="fill" /> Done
        </motion.span>
        <motion.span style={{ opacity: right }}>
          {later === today() ? "Today" : "Tomorrow"} <CalendarBlank size={18} weight="fill" />
        </motion.span>
      </motion.div>
      <motion.div
        className="swipe-fg"
        style={{ x }}
        drag="x"
        dragDirectionLock
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={0.55}
        onDrag={(_, i) => {
          const zone = i.offset.x > 90 ? 1 : i.offset.x < -90 ? -1 : 0;
          if (zone !== armed.current) {
            armed.current = zone;
            if (zone) sfx.toggle();
          }
        }}
        onDragEnd={(e, i) => {
          armed.current = 0;
          const p = "clientX" in e ? { x: (e as PointerEvent).clientX, y: (e as PointerEvent).clientY } : undefined;
          if (i.offset.x > 90) A.completeTask(t.id, p);
          else if (i.offset.x < -90) {
            const prev = { scheduled: t.scheduled, status: t.status };
            A.updateTask(t.id, { scheduled: later, status: t.status === "inbox" ? "next" : t.status });
            toast(`“${t.title}” · ${relDay(later)}`, { undo: () => A.updateTask(t.id, prev) });
          }
        }}
      >
        {children}
      </motion.div>
    </div>
  );
}
