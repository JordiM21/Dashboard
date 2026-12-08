"use client";

/** Weekly review (§5.4): full-canvas stepper, one step per screen, 150 XP shown from the start. */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight, Plus, Warning } from "@phosphor-icons/react";
import { useHub } from "@/lib/hub/store";
import { useLive } from "@/lib/hub/live";
import * as A from "@/lib/hub/actions";
import { XP } from "@/lib/hub/game";
import { goalProgress, projectProgress } from "@/lib/hub/metrics";
import { addDays, dayOf, daysBetween, relDay, today, weekStart } from "@/lib/hub/util";
import { Toolbar, useShell } from "../Shell";
import TaskRow from "../TaskRow";
import { Progress, Pip, spring } from "../ui";
import { VStack, HStack, StackItem } from "@astryxdesign/core/Layout";
import { Heading, Text } from "@astryxdesign/core/Text";
import { Card } from "@astryxdesign/core/Card";
import { Button } from "@astryxdesign/core/Button";
import { Badge } from "@astryxdesign/core/Badge";
import { List, ListItem } from "@astryxdesign/core/List";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { TextInput } from "@astryxdesign/core/TextInput";
import { TextArea } from "@astryxdesign/core/TextArea";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";

const STEPS = ["Clear the Inbox", "Review active projects", "Update manual goals", "Review Waiting", "Pick 3 priorities"];

export default function Review() {
  const s = useHub();
  const live = useLive();
  const router = useRouter();
  const { mobile } = useShell();
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);
  const [picks, setPicks] = useState<string[]>([]);
  const [notes, setNotes] = useState("");
  const [newTask, setNewTask] = useState<Record<string, string>>({});
  const [vals, setVals] = useState<Record<string, number | null>>({});
  const game = s.settings.game !== "off";
  const go = (n: number) => (setDir(n > step ? 1 : -1), setStep(n));

  const inbox = s.tasks.filter((t) => t.status === "inbox" && !t.archivedAt);
  const projects = s.projects.filter((p) => p.status === "active" && !p.archivedAt);
  const manual = s.goals.filter((g) => g.metric === "manual" && g.horizon !== "someday" && !g.archivedAt);
  const waiting = s.tasks.filter((t) => t.status === "waiting" && !t.archivedAt);
  const open = s.tasks.filter((t) => !t.archivedAt && ["next", "doing"].includes(t.status)).sort((a, b) => a.priority - b.priority);

  const finish = () => {
    A.completeReview(picks, notes, weekStart());
    router.push("/today");
  };

  return (
    <>
      <Toolbar areas={false} title="Weekly review" />
      <VStack gap={4} padding={mobile ? 4 : 8} maxWidth={820}>
        <HStack gap={2} vAlign="center">
          <StackItem size="fill">
            <Text type="label" color="secondary">{`Step ${step + 1} of ${STEPS.length}`}</Text>
          </StackItem>
          {game && <Badge variant="success" label={`+${XP.review} XP on completion`} />}
        </HStack>
        <Progress value={(step + 1) / STEPS.length} label="Review progress" />
        <AnimatePresence mode="wait" custom={dir}>
          <motion.section key={step} initial={{ opacity: 0, x: 24 * dir }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 * dir, transition: { duration: 0.15 } }} transition={spring.ui} className="review-step">
            <VStack gap={4}>
              <Heading level={1} type="display-1">{STEPS[step]}</Heading>

              {step === 0 && (
                <>
                  <Text color="secondary">{`Give every captured item a home. ${inbox.length} left.`}</Text>
                  <Card padding={2}>{inbox.length === 0 ? <Done text="Inbox is empty." /> : inbox.map((t) => <TaskRow key={t.id} t={t} />)}</Card>
                  <Text type="supporting">Right-click a row to move it to an area or schedule it.</Text>
                </>
              )}

              {step === 1 && (
                <>
                  <Text color="secondary">Every active project needs a next task.</Text>
                  <VStack gap={2}>
                    {projects.map((p) => {
                      const pr = projectProgress(p.id, s.tasks);
                      const stale = !pr.next && daysBetween(dayOf(p.updatedAt), today()) >= 3;
                      return (
                        <Card key={p.id} padding={5}>
                          <VStack gap={2}>
                            <HStack gap={2} vAlign="center" wrap="wrap">
                              <StackItem size="fill">
                                <Heading level={3}>{p.title}</Heading>
                              </StackItem>
                              {stale && <Badge variant="error" icon={<Warning />} label="No open task for 3+ days" />}
                              <Text type="supporting" hasTabularNumbers>{`${Math.round(pr.pct * 100)}%`}</Text>
                            </HStack>
                            {pr.next ? (
                              <TaskRow t={pr.next} showProject={false} compact />
                            ) : (
                              <HStack
                                as="form"
                                gap={2}
                                vAlign="center"
                                onSubmit={(e: React.FormEvent) => {
                                  e.preventDefault();
                                  if (!newTask[p.id]?.trim()) return;
                                  A.addTask({ title: newTask[p.id].trim(), projectId: p.id, areaId: p.areaId, status: "next" });
                                  setNewTask((x) => ({ ...x, [p.id]: "" }));
                                }}
                              >
                                <StackItem size="fill">
                                  <TextInput label="Next task" isLabelHidden size="sm" width="100%" startIcon={Plus} placeholder="Next task…" value={newTask[p.id] ?? ""} onChange={(v) => setNewTask((x) => ({ ...x, [p.id]: v }))} />
                                </StackItem>
                                <Button size="sm" type="submit" label="Add" />
                              </HStack>
                            )}
                            <HStack gap={1}>
                              <Button size="sm" variant="ghost" label="Pause" onClick={() => A.updateProject(p.id, { status: "paused" })} />
                              <Button size="sm" variant="ghost" label="Mark done" onClick={() => A.updateProject(p.id, { status: "done" })} />
                            </HStack>
                          </VStack>
                        </Card>
                      );
                    })}
                    {projects.length === 0 && <Done text="No active projects." />}
                  </VStack>
                </>
              )}

              {step === 2 && (
                <>
                  <Text color="secondary">Goals that can’t read from a source need a number from you.</Text>
                  <VStack gap={2}>
                    {manual.map((g) => {
                      const p = goalProgress(g, s, live);
                      return (
                        <Card key={g.id} padding={5}>
                          <HStack
                            as="form"
                            gap={3}
                            vAlign="center"
                            wrap="wrap"
                            onSubmit={(e: React.FormEvent) => {
                              e.preventDefault();
                              if (vals[g.id] == null) return;
                              A.logGoal(g.id, vals[g.id]!);
                              setVals((v) => ({ ...v, [g.id]: null }));
                            }}
                          >
                            <StackItem size="fill">
                              <VStack gap={1.5}>
                                <Heading level={3}>{g.title}</Heading>
                                <Progress value={p.pct} />
                                <Text type="supporting">{`Now ${p.value} / ${p.target} ${g.unit}`}</Text>
                              </VStack>
                            </StackItem>
                            <NumberInput label="New value" isLabelHidden size="sm" width={120} placeholder="New value" value={vals[g.id] ?? null} onChange={(v) => setVals((x) => ({ ...x, [g.id]: v }))} />
                            <Button type="submit" variant="secondary" label="Log" />
                          </HStack>
                        </Card>
                      );
                    })}
                    {manual.length === 0 && <Done text="No manual goals to update." />}
                  </VStack>
                </>
              )}

              {step === 3 && (
                <>
                  <Text color="secondary">Still waiting? Nudge, reschedule the follow-up, or close it.</Text>
                  <Card padding={2}>
                    <VStack gap={1}>
                      {waiting.map((t) => (
                        <HStack key={t.id} gap={2} vAlign="center" wrap="wrap">
                          <StackItem size="fill">
                            <TaskRow t={t} />
                          </StackItem>
                          <Text type="supporting">{`Follow up ${relDay(t.followUp) || "—"}`}</Text>
                          <Button size="sm" variant="ghost" label="+3 days" onClick={() => A.updateTask(t.id, { followUp: addDays(today(), 3) })} />
                          <Button size="sm" variant="ghost" label="Unblocked" onClick={() => A.updateTask(t.id, { status: "next" })} />
                        </HStack>
                      ))}
                      {waiting.length === 0 && <Done text="Nothing waiting on anyone." />}
                    </VStack>
                  </Card>
                </>
              )}

              {step === 4 && (
                <>
                  <Text color="secondary">{`Three things that would make next week a win. Each is a weekly quest worth ${XP.priority} XP. ${picks.length}/3`}</Text>
                  <Card padding={2}>
                    <VStack isScrollable style={{ maxHeight: "calc(var(--spacing-12) * 9)" }}>
                      <List aria-label="Open tasks">
                        {open.map((t) => {
                          const on = picks.includes(t.id);
                          return (
                            <ListItem
                              key={t.id}
                              itemKey={t.id}
                              isSelected={on}
                              isDisabled={!on && picks.length >= 3}
                              onClick={() => setPicks((p) => (on ? p.filter((x) => x !== t.id) : [...p, t.id]))}
                              startContent={<CheckboxInput label={t.title} isLabelHidden value={on} onChange={() => setPicks((p) => (on ? p.filter((x) => x !== t.id) : [...p, t.id]))} />}
                              label={t.title}
                              endContent={<Badge label={`P${t.priority}`} />}
                            />
                          );
                        })}
                      </List>
                    </VStack>
                  </Card>
                  <TextArea label="Notes for next week" isOptional rows={3} width="100%" value={notes} onChange={setNotes} />
                </>
              )}
            </VStack>
          </motion.section>
        </AnimatePresence>

        <HStack gap={2} vAlign="center">
          <Button variant="secondary" icon={<ArrowLeft />} label="Back" isDisabled={step === 0} onClick={() => go(step - 1)} />
          <StackItem size="fill">{null}</StackItem>
          {step < STEPS.length - 1 ? (
            <Button variant="primary" endContent={<ArrowRight />} label="Next" onClick={() => go(step + 1)} />
          ) : (
            <Button variant="primary" label="Complete review" endContent={game ? <Badge variant="success" label={`+${XP.review}`} /> : undefined} onClick={finish} isDisabled={picks.length === 0} />
          )}
        </HStack>
      </VStack>
    </>
  );
}

function Done({ text }: { text: string }) {
  return <EmptyState isCompact title={text} icon={<Pip state="happy" size={56} />} />;
}
