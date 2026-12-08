"use client";

/** Project page (§5.3, §10 Tasks): outcome, progress, milestones track, tasks. */
import { useState, type CSSProperties } from "react";
import NextLink from "next/link";
import { useParams } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, Flag, Plus, Warning, Copy, X, Note as NoteIcon } from "@phosphor-icons/react";
import { useHub } from "@/lib/hub/store";
import * as A from "@/lib/hub/actions";
import { projectProgress } from "@/lib/hub/metrics";
import { formatDateDMY, uid, today } from "@/lib/hub/util";
import type { Milestone, Project as P } from "@/lib/hub/types";
import { Toolbar, useShell } from "../Shell";
import TaskRow, { projectColor, rowMotion } from "../TaskRow";
import { Select, Check, Fade, Segmented, useDropdown, Empty, DateField, AreaDot } from "../ui";
import { CoverPicker, IconPicker } from "../Customize";
import { VStack, HStack, StackItem } from "@astryxdesign/core/Layout";
import { Heading, Text } from "@astryxdesign/core/Text";
import { Card } from "@astryxdesign/core/Card";
import { Button } from "@astryxdesign/core/Button";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Badge } from "@astryxdesign/core/Badge";
import { Icon } from "@astryxdesign/core/Icon";
import { TextInput } from "@astryxdesign/core/TextInput";
import { List, ListItem } from "@astryxdesign/core/List";

export default function Project() {
  const { id } = useParams<{ id: string }>();
  const s = useHub();
  const { inspect, mobile } = useShell();
  const drop = useDropdown();
  const p = s.projects.find((x) => x.id === id);
  const [title, setTitle] = useState("");
  const [ms, setMs] = useState("");
  if (!p)
    return (
      <>
        <Toolbar title="Project" areas={false} />
        <VStack padding={8}>
          <Empty text="This project doesn’t exist." />
        </VStack>
      </>
    );
  const up = (patch: Partial<P>) => A.updateProject(p.id, patch);
  const pr = projectProgress(p.id, s.tasks);
  const area = s.areas.find((a) => a.id === p.areaId);
  const done = s.tasks.filter((t) => t.projectId === p.id && t.status === "done" && !t.archivedAt);
  const notes = s.notes.filter((n) => n.projectId === p.id && !n.archivedAt);
  const milestones = [...p.milestones].sort((a, b) => (a.date ?? "9").localeCompare(b.date ?? "9"));
  const setMilestone = (mid: string, patch: Partial<Milestone>) => up({ milestones: p.milestones.map((m) => (m.id === mid ? { ...m, ...patch } : m)) });

  return (
    <>
      <Toolbar title="Tasks" areas={false}>
        <Button size="sm" variant="ghost" icon={<ArrowLeft />} label="Projects" href="/tasks" as={NextLink} onClick={() => A.setUi({ taskView: "projects" })} />
      </Toolbar>
      <Fade>
        <VStack gap={4} padding={mobile ? 4 : 8} maxWidth={1040}>
          {p.cover && <CoverPicker value={p.cover} onChange={(cover) => up({ cover })} height={180} />}
          <HStack gap={2} vAlign="center" wrap="wrap">
            {!p.cover && <CoverPicker value={undefined} onChange={(cover) => up({ cover })} />}
            {area && <AreaDot area={area} />}
            <Select style={{ width: "calc(var(--spacing-12) * 3)" }} value={p.areaId} onChange={(e) => up({ areaId: e.target.value })} aria-label="Area">
              {s.areas.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </Select>
            <Segmented label="Project status" size="sm" value={p.status} onChange={(v) => up({ status: v })} options={(["planned", "active", "paused", "done", "dropped"] as const).map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1) }))} />
            <StackItem size="fill" />
            <Button size="sm" variant="secondary" icon={<Copy />} label="Save as template" onClick={() => A.saveTemplate(p.id)} />
            <Button size="sm" variant="secondary" icon={<Plus />} label="From template" onClick={(e) => drop(e, s.templates.map((t) => ({ label: t.name, hint: `${t.tasks.length} tasks`, onClick: () => A.applyTemplate(t.id, { projectId: p.id }) })))} />
          </HStack>

          <VStack gap={1}>
            <HStack gap={3} vAlign="center">
              <IconPicker icon={p.icon ?? "Kanban"} color={projectColor(p)} size={48} onIcon={(icon) => up({ icon })} onColor={(color) => up({ color })} label="Icon and colour" />
              <input className="input-bare display-xl inline-edit" value={p.title} onChange={(e) => up({ title: e.target.value })} aria-label="Project title" />
            </HStack>
            <textarea className="input-bare project-outcome" rows={1} value={p.outcome} placeholder="One sentence: what does done look like?" onChange={(e) => up({ outcome: e.target.value })} aria-label="Outcome" />
            <textarea
              className="input-bare callout inline-edit project-desc"
              rows={Math.max(1, (p.description ?? "").split("\n").length)}
              value={p.description ?? ""}
              placeholder="Add a description, context, links…"
              onChange={(e) => up({ description: e.target.value })}
              aria-label="Description"
            />
          </VStack>

          <Card padding={5}>
            <VStack gap={4}>
              <HStack gap={3} vAlign="center" wrap="wrap">
                <Heading level={2} type="display-2">{Math.round(pr.pct * 100)}%</Heading>
                <Text color="secondary">
                  {pr.done}/{pr.total} tasks · by estimated minutes
                </Text>
                <StackItem size="fill" />
                <Text color="secondary">Target</Text>
                <DateField label="Target" width={160} value={p.target} onChange={(target) => up({ target })} />
              </HStack>
              <figure className="boss-hp" style={{ height: "var(--spacing-3)", margin: 0 }}>
                <i style={{ width: `${pr.pct * 100}%`, left: 0, right: "auto", background: area?.color ?? "var(--accent)" } as CSSProperties} />
              </figure>

              <ol className="ms-track">
                {milestones.map((m) => (
                  <li key={m.id}>
                    <Check square checked={m.done} label={m.title} onChange={() => setMilestone(m.id, { done: !m.done })} />
                    <input className="input-bare callout" data-done={m.done || undefined} value={m.title} onChange={(e) => setMilestone(m.id, { title: e.target.value })} aria-label="Milestone" />
                    <HStack gap={0.5} vAlign="center">
                      <DateField label="Milestone date" width={140} value={m.date} onChange={(date) => setMilestone(m.id, { date })} />
                      <IconButton size="sm" variant="ghost" label="Remove milestone" icon={<X />} onClick={() => up({ milestones: p.milestones.filter((x) => x.id !== m.id) })} />
                    </HStack>
                  </li>
                ))}
                <li>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!ms.trim()) return;
                      up({ milestones: [...p.milestones, { id: uid(), title: ms.trim(), date: null, done: false }] });
                      setMs("");
                    }}
                  >
                    <i className="ms-new">
                      <Flag size={10} />
                    </i>
                    <input className="input-bare callout" placeholder="Add milestone" value={ms} onChange={(e) => setMs(e.target.value)} aria-label="Add milestone" />
                  </form>
                </li>
              </ol>
            </VStack>
          </Card>

          <Card padding={3}>
            <VStack gap={2}>
              <HStack gap={2} vAlign="center" style={{ padding: "0 var(--spacing-2)" }}>
                <Heading level={3}>Tasks</Heading>
                {p.status === "active" && !pr.next && <Badge variant="warning" icon={<Warning />} label="No next task" />}
              </HStack>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!title.trim()) return;
                  A.addTask({ title: title.trim(), projectId: p.id, areaId: p.areaId, status: "next" });
                  setTitle("");
                }}
              >
                <TextInput label="Add a task to this project" isLabelHidden width="100%" startIcon={<Plus />} placeholder="Add a task to this project" value={title} onChange={setTitle} />
              </form>
              <ol className="plain-list">
                <AnimatePresence initial={false}>
                  {pr.open.map((t) => (
                    <motion.li key={t.id} {...rowMotion}>
                      <TaskRow t={t} showProject={false} />
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ol>
              {done.length > 0 && (
                <details>
                  <summary className="fold-summary">
                    <Text type="supporting" color="secondary">{done.length} done</Text>
                  </summary>
                  {done.map((t) => (
                    <TaskRow key={t.id} t={t} showProject={false} compact />
                  ))}
                </details>
              )}
            </VStack>
          </Card>

          <Card padding={5}>
            <VStack gap={3}>
              <HStack gap={2} vAlign="center">
                <StackItem size="fill">
                  <Heading level={3}>Notes</Heading>
                </StackItem>
                <Button size="sm" variant="secondary" icon={<Plus />} label="Note" onClick={() => inspect({ kind: "note", id: A.addNote({ title: `${p.title} · ${formatDateDMY(today())}`, projectId: p.id, areaId: p.areaId }).id })} />
              </HStack>
              {notes.length === 0 ? (
                <Text color="secondary">No notes yet.</Text>
              ) : (
                <List aria-label="Project notes" density="compact">
                  {notes.map((n) => (
                    <ListItem key={n.id} itemKey={n.id} startContent={<Icon icon={NoteIcon} size="sm" color="secondary" />} label={n.title} endContent={<Text type="supporting" color="secondary">{formatDateDMY(n.updatedAt)}</Text>} onClick={() => inspect({ kind: "note", id: n.id })} />
                  ))}
                </List>
              )}
            </VStack>
          </Card>
        </VStack>
      </Fade>
    </>
  );
}
