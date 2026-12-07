"use client";

/** Goals (§5.4, §10): the pinned boss is the focal point; other goals as smaller bosses by horizon; Someday plans as folders. */
import { useMemo, useState, type CSSProperties } from "react";
import NextLink from "next/link";
import { Lightning, Plus, CalendarCheck, Skull } from "@phosphor-icons/react";
import { useHub } from "@/lib/hub/store";
import { useLive } from "@/lib/hub/live";
import * as A from "@/lib/hub/actions";
import { XP } from "@/lib/hub/game";
import { goalProgress, ledger, monthNet, mrrHistory, newPaying, payingStudents, weekDamage } from "@/lib/hub/metrics";
import { money, monthKey, monthName, prevMonth, weekStart } from "@/lib/hub/util";
import type { Goal, Horizon } from "@/lib/hub/types";
import { Toolbar, useArea, useShell } from "../Shell";
import { BossCard } from "./Today";
import { BossHp } from "../game";
import { Fade, Progress, AreaDot, IconByName } from "../ui";
import { coverCss } from "../Customize";
import { Stat } from "./Finance";
import { VStack, HStack, StackItem } from "@astryxdesign/core/Layout";
import { Heading, Text } from "@astryxdesign/core/Text";
import { Card } from "@astryxdesign/core/Card";
import { ClickableCard } from "@astryxdesign/core/ClickableCard";
import { Grid } from "@astryxdesign/core/Grid";
import { Button } from "@astryxdesign/core/Button";
import { Badge } from "@astryxdesign/core/Badge";
import { Icon } from "@astryxdesign/core/Icon";
import { List, ListItem } from "@astryxdesign/core/List";
import { TextArea } from "@astryxdesign/core/TextArea";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";

/** A small bar chart: one rounded pill per value, the latest highlighted. */
export function PillBars({ data, fmt, kind, hiLast = true }: { data: { label: string; value: number }[]; fmt: (n: number) => string; kind?: "xp"; hiLast?: boolean }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <HStack className="pillbars" role="img" aria-label={data.map((d) => `${d.label} ${fmt(d.value)}`).join(", ")}>
      {data.map((d, i) => (
        <VStack key={d.label + i} className={`pillbar ${kind ?? ""}`} data-hi={hiLast && i === data.length - 1}>
          <Text className="bubble" type="supporting" size="xsm" hasTabularNumbers>{fmt(d.value)}</Text>
          <i style={{ height: `${Math.max(6, (d.value / max) * 100)}%` }} />
          <Text className="lbl" type="supporting" size="xsm">{d.label}</Text>
        </VStack>
      ))}
    </HStack>
  );
}

const HORIZON_TITLE = { week: "This week", quarter: "This quarter", year: "This year" } as const;

export default function Goals() {
  const s = useHub();
  const live = useLive();
  const { match } = useArea();
  const { inspect, mobile } = useShell();
  const [monthly, setMonthly] = useState(false);
  const game = s.settings.game !== "off";
  const goals = s.goals.filter((g) => !g.archivedAt && match(g.areaId));
  const boss = goals.find((g) => g.pinned && g.metric === "mrr") ?? goals.find((g) => g.pinned);
  const bossP = boss ? goalProgress(boss, s, live) : null;
  const hist = useMemo(() => mrrHistory(live, s), [live, s]);
  const reviewedThisWeek = s.reviews.some((r) => r.week === weekStart() || r.doneAt >= weekStart());
  const create = (horizon: Horizon) => inspect({ kind: "goal", id: A.addGoal({ title: horizon === "someday" ? "New plan" : "New goal", areaId: s.ui.area === "all" ? "let" : s.ui.area, horizon }).id });
  const SectionHead = ({ title, add, onAdd }: { title: string; add: string; onAdd: () => void }) => (
    <HStack gap={2} vAlign="center">
      <Text type="label" color="secondary">{title}</Text>
      <StackItem size="fill">{null}</StackItem>
      <Button size="sm" variant="ghost" icon={<Plus />} label={add} onClick={onAdd} />
    </HStack>
  );

  return (
    <>
      <Toolbar title="Goals">
        <Button size="sm" variant="ghost" label="Character sheet" href="/character" as={NextLink} />
      </Toolbar>
      <Fade>
        <VStack gap={mobile ? 5 : 8} padding={mobile ? 4 : 8} maxWidth={1280}>
          <HStack gap={2} vAlign="end" wrap="wrap">
            <StackItem size="fill">
              <VStack gap={1}>
                <Heading level={1} type="display-1">Goals</Heading>
                <Text color="secondary">Numbers to hit by a date. Projects get you there.</Text>
              </VStack>
            </StackItem>
            <Button variant="secondary" icon={<CalendarCheck />} label="Monthly review" onClick={() => setMonthly(true)} />
            <Button
              variant="primary"
              icon={<Lightning weight="fill" />}
              label={reviewedThisWeek ? "Review again" : "Weekly review"}
              endContent={game && !reviewedThisWeek ? <Badge variant="success" label={`+${XP.review}`} /> : undefined}
              href="/goals/review"
              as={NextLink}
            />
          </HStack>

          {boss && bossP && (
            <Grid columns={{ minWidth: 320, max: 2, repeat: "fit" }} gap={4} className="goals-hero">
              <BossCard title={boss.title} p={bossP} damage={boss.metric === "mrr" ? weekDamage(live, s) : 0} large />
              <Card padding={5}>
                <VStack gap={3}>
                  <Heading level={3}>MRR, last 6 months</Heading>
                  <PillBars data={hist.map((h) => ({ label: monthName(h.month), value: h.value }))} fmt={(n) => `$${money(n)}`} />
                  <Text type="supporting">{`${payingStudents(live, s).length} paying students · ${newPaying(live, s, monthKey()).length} new this month`}</Text>
                </VStack>
              </Card>
            </Grid>
          )}

          {(["week", "quarter", "year"] as const).map((h) => {
            const list = goals.filter((g) => g.horizon === h && g.id !== boss?.id);
            return (
              <VStack as="section" key={h} gap={3}>
                <SectionHead title={HORIZON_TITLE[h]} add="Goal" onAdd={() => create(h)} />
                {list.length === 0 ? (
                  <Text type="supporting">{`No ${h} goals.`}</Text>
                ) : (
                  <Grid columns={{ minWidth: 280, repeat: "fill" }} gap={4}>
                    {list.map((g) => (
                      <MiniBoss key={g.id} g={g} onOpen={() => inspect({ kind: "goal", id: g.id })} />
                    ))}
                  </Grid>
                )}
              </VStack>
            );
          })}

          <VStack as="section" gap={3}>
            <SectionHead title="Someday · plans" add="Plan" onAdd={() => create("someday")} />
            <Grid columns={{ minWidth: 220, repeat: "fill" }} gap={4}>
              {goals
                .filter((g) => g.horizon === "someday")
                .map((g) => {
                  const a = s.areas.find((x) => x.id === g.areaId);
                  const st = g.planStatus ?? "idea";
                  return (
                    <ClickableCard key={g.id} label={g.title} padding={4} className="plan-card" style={{ "--c": a?.color } as CSSProperties} onClick={() => inspect({ kind: "goal", id: g.id })}>
                      <VStack gap={2}>
                        {g.cover && <figure className="card-cover" style={{ background: coverCss(g.cover) }} aria-hidden />}
                        <HStack gap={2} vAlign="center">
                          <HStack className="folder-icon" style={{ color: a?.color }}>
                            <IconByName name={g.icon ?? "Folder"} weight="duotone" />
                          </HStack>
                          <Text type="supporting">{a?.name ?? ""}</Text>
                        </HStack>
                        <Heading level={3}>{g.title}</Heading>
                        <Text type="supporting">{`${g.timeframe || "No timeframe"}${g.budget ? ` · $${money(g.budget)}` : ""}`}</Text>
                        <HStack>
                          <Badge variant={st === "booked" || st === "done" ? "success" : st === "saving" ? "warning" : "neutral"} label={st[0].toUpperCase() + st.slice(1)} />
                        </HStack>
                      </VStack>
                    </ClickableCard>
                  );
                })}
            </Grid>
          </VStack>
        </VStack>
      </Fade>
      <MonthlySheet open={monthly} onClose={() => setMonthly(false)} />
    </>
  );
}

function MiniBoss({ g, onOpen }: { g: Goal; onOpen: () => void }) {
  const s = useHub();
  const live = useLive();
  const p = goalProgress(g, s, live);
  const a = s.areas.find((x) => x.id === g.areaId);
  const game = s.settings.game !== "off";
  const fmt = (n: number) => (g.unit === "$" ? `$${money(n)}` : `${money(n)}`);
  return (
    <ClickableCard label={g.title} padding={5} className="goal-card" style={{ "--edge": a?.color } as CSSProperties} onClick={onOpen}>
      <VStack gap={2}>
        <HStack gap={2} vAlign="center">
          {g.icon ? (
            <HStack style={{ color: a?.color }}>
              <IconByName name={g.icon} size={16} weight="duotone" />
            </HStack>
          ) : (
            <AreaDot area={a} />
          )}
          <Text type="supporting">{a?.name ?? ""}</Text>
          <StackItem size="fill">{null}</StackItem>
          {p.defeated ? <Badge variant="success" label="Defeated" /> : game && <Icon icon={Skull} size="sm" color="purple" />}
        </HStack>
        <VStack gap={0.5}>
          <Heading level={3}>{g.title}</Heading>
          {g.description && <Text type="supporting" maxLines={2}>{g.description}</Text>}
        </VStack>
        <HStack gap={1} vAlign="end">
          <Heading level={4} type="display-3">{fmt(p.value)}</Heading>
          <Text color="secondary">{`/ ${fmt(p.target)} ${g.unit !== "$" ? g.unit : ""}`}</Text>
        </HStack>
        {game ? <BossHp pct={p.pct} /> : <Progress value={p.pct} />}
        <Text type="supporting">{p.pace ?? (p.defeated ? "Done." : "No deadline")}</Text>
      </VStack>
    </ClickableCard>
  );
}

function MonthlySheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useHub();
  const live = useLive();
  const month = new Date().getDate() <= 7 ? prevMonth(monthKey()) : monthKey();
  const existing = s.monthly.find((m) => m.month === month);
  const [text, setText] = useState(existing?.reflection ?? "");
  const net = monthNet(ledger(live, s), month);
  const inS = newPaying(live, s, month);
  const out = live.students.filter((x) => s.studentMeta[x.id]?.churnedAt?.startsWith(month));
  const tasksByArea = s.areas.map((a) => ({ a, n: s.tasks.filter((t) => t.areaId === a.id && t.completedAt?.startsWith(month)).length }));
  const big = (v: string) => <Heading level={4} type="display-3">{v}</Heading>;
  return (
    <Dialog isOpen={open} onOpenChange={(o) => !o && onClose()} purpose="form" width={640}>
      <DialogHeader title={`Monthly review · ${monthName(month)} ${month.slice(0, 4)}`} onOpenChange={(o) => !o && onClose()} />
      <VStack gap={4} padding={5}>
        <Grid columns={{ minWidth: 120, max: 4, repeat: "fit" }} gap={3}>
          <Stat label="Revenue" value={big(`$${money(net.income)}`)} />
          <Stat label="Net (business)" value={big(`$${money(net.net)}`)} />
          <Stat label="Students in" value={big(`+${inS.length}`)} />
          <Stat label="Students out" value={big(`−${out.length}`)} />
        </Grid>
        <VStack gap={1}>
          <Text type="label" color="secondary">Tasks done by area</Text>
          <List density="compact" aria-label="Tasks done by area">
            {tasksByArea.map(({ a, n }) => (
              <ListItem key={a.id} itemKey={a.id} startContent={<AreaDot area={a} />} label={a.name} endContent={<Text weight="semibold" hasTabularNumbers>{String(n)}</Text>} />
            ))}
          </List>
        </VStack>
        <TextArea label="Reflection" rows={4} width="100%" value={text} onChange={setText} placeholder="What worked, what didn’t, what changes next month?" />
        <HStack gap={2} vAlign="center">
          <StackItem size="fill">
            <Text type="supporting">{existing ? "Saved — edit and save again." : "Three months in a row unlocks Bookkeeper."}</Text>
          </StackItem>
          <Button variant="primary" label="Save review" onClick={() => (A.saveMonthly(month, text), onClose())} />
        </HStack>
      </VStack>
    </Dialog>
  );
}
