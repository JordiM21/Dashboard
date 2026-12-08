"use client";

/** Inbox (§5.2): capture lands here with no required fields; triage is one keystroke per item. */
import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Tray, Plus } from "@phosphor-icons/react";
import { useHub } from "@/lib/hub/store";
import * as A from "@/lib/hub/actions";
import { XP } from "@/lib/hub/game";
import { addDays, today, weekStart, formatDateDMY } from "@/lib/hub/util";
import { Toolbar, useArea, useShell } from "../Shell";
import TaskRow, { rowMotion } from "../TaskRow";
import { Fade, Pip, useDropdown, AreaDot } from "../ui";
import { VStack, HStack, StackItem } from "@astryxdesign/core/Layout";
import { Heading, Text } from "@astryxdesign/core/Text";
import { Card } from "@astryxdesign/core/Card";
import { Button } from "@astryxdesign/core/Button";
import { Kbd } from "@astryxdesign/core/Kbd";
import { Icon } from "@astryxdesign/core/Icon";
import { EmptyState } from "@astryxdesign/core/EmptyState";

export default function Inbox() {
  const s = useHub();
  const { areas } = useArea();
  const { quickAdd, inspect, mobile } = useShell();
  const drop = useDropdown();
  const items = useMemo(() => s.tasks.filter((t) => t.status === "inbox" && !t.archivedAt).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)), [s.tasks]);
  const [sel, setSel] = useState(0);
  const cur = items[Math.min(sel, items.length - 1)];
  const zeroToday = s.game.inboxZeroDays.includes(today());

  const toNote = (id: string) => {
    const t = s.tasks.find((x) => x.id === id)!;
    const n = A.addNote({ title: t.title, body: t.notes, areaId: t.areaId });
    A.archive("tasks", id, "Converted to note");
    inspect({ kind: "note", id: n.id });
  };
  const toItem = (id: string, collectionId: string) => {
    const t = s.tasks.find((x) => x.id === id)!;
    A.addItem(collectionId, t.title);
    A.archive("tasks", id, `Moved to ${s.collections.find((c) => c.id === collectionId)?.name}`);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName) || document.querySelector(".scrim, dialog[open]")) return;
      if (!cur) return;
      const k = e.key.toLowerCase();
      const done = () => e.preventDefault();
      if (k === "j") (done(), setSel((i) => Math.min(items.length - 1, i + 1)));
      else if (k === "k") (done(), setSel((i) => Math.max(0, i - 1)));
      else if (/^[1-9]$/.test(k) && areas[Number(k) - 1]) (done(), A.updateTask(cur.id, { areaId: areas[Number(k) - 1].id, status: "next" }));
      else if (k === "t") (done(), A.updateTask(cur.id, { scheduled: today(), status: "next" }));
      else if (k === "m") (done(), A.updateTask(cur.id, { scheduled: addDays(today(), 1), status: "next" }));
      else if (k === "w") (done(), A.updateTask(cur.id, { scheduled: addDays(weekStart(), 7), status: "next" }));
      else if (k === "x") (done(), A.updateTask(cur.id, { status: "next" }));
      else if (k === "e") (done(), toNote(cur.id));
      else if (k === "backspace" || k === "delete") (done(), A.archive("tasks", cur.id, "Dropped from Inbox"));
      else if (k === "enter") (done(), inspect({ kind: "task", id: cur.id }));
    };
    // Capture phase: triage keys (1–6, T, E…) win over the global shortcuts on this page.
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });

  const keys: [string, string][] = [
    ["J K", "move"],
    [`1–${areas.length}`, "area"],
    ["T", "today"],
    ["M", "tomorrow"],
    ["W", "next week"],
    ["X", "to Next"],
    ["E", "to note"],
    ["⌫", "drop"],
    ["↵", "open"],
  ];

  return (
    <>
      <Toolbar title="Inbox" areas={false}>
        <Text type="supporting" color="secondary">{items.length} to triage</Text>
      </Toolbar>
      <Fade>
        <VStack gap={mobile ? 4 : 6} padding={mobile ? 4 : 8} maxWidth={920}>
          <HStack gap={2} vAlign="end" wrap="wrap">
            <StackItem size="fill">
              <VStack gap={1}>
                <Heading level={1} type="display-1">Inbox</Heading>
                <Text color="secondary">Brain dump. Sort each item once: task, note or drop.</Text>
              </VStack>
            </StackItem>
            <Button variant="secondary" icon={<Plus />} label="Capture" endContent={<Kbd keys="N" />} onClick={() => quickAdd("")} />
          </HStack>

          {items.length > 0 && !mobile && (
            <HStack gap={3} wrap="wrap" className="inbox-keys">
              {keys.map(([k, l]) => (
                <HStack key={k} gap={1} vAlign="center">
                  <Kbd keys={k} />
                  <Text type="supporting" color="secondary">{l}</Text>
                </HStack>
              ))}
            </HStack>
          )}

          <Card padding={2}>
            {items.length === 0 ? (
              <EmptyState
                icon={<Pip state="happy" size={80} />}
                title="Inbox zero"
                description={zeroToday ? `Logged for ${formatDateDMY(today())} · +${XP.inbox} XP earned. ${s.game.inboxZeroDays.length}/10 days toward Zero Inbox.` : "Nothing waiting. Capture with N from anywhere."}
              />
            ) : (
              <ol className="plain-list">
                <AnimatePresence initial={false}>
                  {items.map((t, i) => (
                    <motion.li key={t.id} {...rowMotion} onMouseEnter={() => setSel(i)} onContextMenu={() => setSel(i)}>
                      <HStack gap={2} vAlign="center" style={{ paddingRight: "var(--spacing-2)" }}>
                        <StackItem size="fill">
                          <TaskRow t={t} selected={i === sel} />
                        </StackItem>
                        {!mobile && <Text type="supporting" color="secondary">{formatDateDMY(t.createdAt).slice(0, 5)}</Text>}
                        <StackItem size="static">
                        <Button
                          size="sm"
                          variant="ghost"
                          label="Triage"
                          onClick={(e) =>
                            drop(e, [
                              ...areas.map((a, n) => ({ label: a.name, hint: String(n + 1), icon: <AreaDot area={a} />, onClick: () => A.updateTask(t.id, { areaId: a.id, status: "next" as const }) })),
                              { sep: true, label: "" },
                              { label: "Convert to note", hint: "E", onClick: () => toNote(t.id) },
                              ...s.collections.filter((c) => !c.archivedAt).map((c) => ({ label: `Add to ${c.name}`, onClick: () => toItem(t.id, c.id) })),
                            ])
                          }
                        />
                        </StackItem>
                      </HStack>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ol>
            )}
          </Card>
          {items.length > 0 && (
            <HStack gap={1} vAlign="center">
              <Icon icon={Tray} size="xsm" color="secondary" />
              <Text type="supporting" color="secondary">Empty it today for +{XP.inbox} XP.</Text>
            </HStack>
          )}
        </VStack>
      </Fade>
    </>
  );
}
