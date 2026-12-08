"use client";

/** Player Dock (§3): level + XP, done-today feed, up-next list, achievements, companion. */
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { SidebarSimple } from "@phosphor-icons/react";
import { useHub } from "@/lib/hub/store";
import { ACHIEVEMENTS, levelFromXp, totalXp, isFocus } from "@/lib/hub/game";
import { onFx } from "@/lib/hub/fx";
import * as A from "@/lib/hub/actions";
import { addDays, dayOf, hhmm, relDay, today } from "@/lib/hub/util";
import type { Task } from "@/lib/hub/types";
import { pipLine } from "@/lib/hub/pip";
import { Badge, LevelRing } from "./game";
import { Pip, spring } from "./ui";
import { coverCss } from "./Customize";
import { useShell } from "./Shell";
import { VStack, HStack, StackItem } from "@astryxdesign/core/Layout";
import { Heading, Text } from "@astryxdesign/core/Text";
import { Card } from "@astryxdesign/core/Card";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Tooltip } from "@astryxdesign/core/Tooltip";
import { taskColor } from "./TaskRow";

export function usePlayer() {
  const s = useHub();
  return useMemo(() => {
    const total = totalXp(s.game.xp);
    return { total, ...levelFromXp(total) };
  }, [s.game.xp]);
}

/** Everything still open, in the order it's coming up: today (incl. overdue), tomorrow, the next 7 days, then the undated pile. */
function UpNext() {
  const s = useHub();
  const { inspect } = useShell();
  const t = today();
  const groups = useMemo(() => {
    const out: { key: string; label: string; tone: string; tasks: (Task & { when?: string })[] }[] = [
      { key: "today", label: "Today", tone: "var(--accent)", tasks: [] },
      { key: "tmr", label: "Tomorrow", tone: "var(--text-1)", tasks: [] },
      { key: "week", label: "Next 7 days", tone: "var(--text-2)", tasks: [] },
      { key: "inbox", label: "Inbox & unscheduled", tone: "var(--warning-ink)", tasks: [] },
    ];
    const tmr = addDays(t, 1);
    const wk = addDays(t, 7);
    for (const x of s.tasks) {
      if (x.archivedAt || x.status === "done" || x.status === "dropped") continue;
      const when = [x.scheduled, x.due].filter((d): d is string => !!d).sort()[0];
      const g = x.status === "inbox" || !when ? 3 : when <= t ? 0 : when === tmr ? 1 : when <= wk ? 2 : -1;
      if (g >= 0) out[g].tasks.push({ ...x, when });
    }
    for (const g of out) g.tasks.sort((a, b) => (a.when ?? "9").localeCompare(b.when ?? "9") || a.priority - b.priority);
    return out.filter((g) => g.tasks.length);
  }, [s.tasks, t]);

  return (
    <Card padding={3} className="up-next" aria-label="Up next">
      <Text type="label" color="secondary">Up next</Text>
      {groups.length === 0 && <Text color="secondary">Nothing planned. Enjoy it.</Text>}
      {groups.map((g) => (
        <VStack key={g.key} gap={0.5}>
          <HStack gap={1.5} vAlign="center" className="up-next-head" style={{ color: g.tone }}>
            <Text type="supporting" weight="semibold" color="inherit">{g.label}</Text>
            <Text type="supporting" color="secondary">{g.tasks.length}</Text>
          </HStack>
          {g.tasks.map((x) => (
            <button key={x.id} className="up-next-row" style={{ "--tc": taskColor(s, x) } as CSSProperties} onClick={() => inspect({ kind: "task", id: x.id })}>
              <Text className="truncate grow">{x.title}</Text>
              {g.key === "week" || (g.key === "today" && x.when! < t) ? (
                <Text type="supporting" color={x.when! < t ? "inherit" : "secondary"} style={x.when! < t ? { color: "var(--color-text-error)" } : undefined}>
                  {relDay(x.when)}
                </Text>
              ) : null}
            </button>
          ))}
        </VStack>
      ))}
    </Card>
  );
}

export default function Dock({ rail }: { rail: boolean }) {
  const s = useHub();
  const p = usePlayer();
  const [glow, setGlow] = useState(false);
  const [banner, setBanner] = useState<number | null>(null);
  const [mood, setMood] = useState<"happy" | "hyped" | null>(null);

  useEffect(
    () =>
      onFx((e) => {
        if (e.type === "xp") {
          setTimeout(() => setGlow(true), 480);
          setTimeout(() => setGlow(false), 1700);
          setMood((m) => m ?? "happy");
          setTimeout(() => setMood((m) => (m === "happy" ? null : m)), 2400);
        }
        if (e.type === "levelup") {
          setBanner(e.level);
          setMood("hyped");
          setTimeout(() => setBanner(null), 4200);
          setTimeout(() => setMood(null), 4200);
        }
      }),
    []
  );

  const t = today();
  const doneToday = s.game.xp.filter((e) => dayOf(e.at) === t).slice(-6).reverse();
  const unlocked = ACHIEVEMENTS.filter((a) => s.game.unlocked[a.id]).sort((a, b) => (s.game.unlocked[b.id] > s.game.unlocked[a.id] ? 1 : -1));
  const questsLeft = s.tasks.filter((x) => isFocus(x, t)).length;
  const companion = mood ?? "idle";
  const status = questsLeft === 0 ? "All quests clear. Go touch grass." : `${questsLeft} quest${questsLeft === 1 ? "" : "s"} left`;

  if (rail) {
    return (
      <VStack gap={4} hAlign="center" className="dock">
        <Link href="/character" aria-label={`Level ${p.level}`}>
          <LevelRing pct={p.pct} level={p.level} size={48} stroke={4} glow={glow} />
        </Link>
        <i id="dock-xp" className="dock-xp-anchor" />
        <StackItem size="fill" />
        <IconButton variant="ghost" label="Expand dock" tooltip="Expand dock (Ctrl .)" icon={<SidebarSimple style={{ transform: "scaleX(-1)" }} />} onClick={() => A.setSettings({ dock: "open" })} />
      </VStack>
    );
  }

  return (
    <VStack gap={4} className="dock">
      <HStack gap={3} vAlign="center">
        <Link href="/character" aria-label="Character sheet">
          <LevelRing pct={p.pct} level={p.level} size={72} glow={glow} />
        </Link>
        <StackItem size="fill">
          <VStack gap={1.5}>
            <HStack gap={2} vAlign="center">
              {s.settings.avatar && <figure className="avatar" style={{ margin: 0, width: 22, height: 22, background: coverCss(s.settings.avatar) }} />}
              <StackItem size="fill">
                <Text weight="semibold">{s.settings.ownerName}</Text>
              </StackItem>
              <IconButton size="sm" variant="ghost" label="Collapse dock" tooltip="Collapse dock (Ctrl .)" icon={<SidebarSimple style={{ transform: "scaleX(-1)" }} />} onClick={() => A.setSettings({ dock: "rail" })} />
            </HStack>
            <figure id="dock-xp" className="progress xp" style={{ margin: 0, ...(glow ? { boxShadow: "0 0 24px var(--glow)" } : {}) }}>
              <i style={{ width: `${Math.round(p.pct * 100)}%` }} />
            </figure>
            <Text type="supporting" color="secondary">
              {p.into.toLocaleString()} / {p.need.toLocaleString()} XP
            </Text>
          </VStack>
        </StackItem>
      </HStack>

      <AnimatePresence>
        {banner && (
          <motion.section className="banner-level" initial={{ y: -20, opacity: 0, height: 0 }} animate={{ y: 0, opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={spring.reward}>
            <Heading level={3} type="display-3">Level {banner}</Heading>
            <Text type="supporting" color="inherit">Unlocked. Keep going.</Text>
          </motion.section>
        )}
      </AnimatePresence>

      <Card padding={3} aria-label="Done today">
        <VStack gap={2}>
          <Text type="label" color="secondary">Done today</Text>
          {doneToday.length === 0 ? (
            <Text color="secondary">Nothing yet. Your first win shows up here.</Text>
          ) : (
            <ol className="plain-list">
              <AnimatePresence initial={false}>
                {doneToday.map((e) => (
                  <motion.li key={e.id} className="done-row" initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={spring.ui}>
                    <Text className="truncate grow">{e.label}</Text>
                    <Text type="supporting" color="secondary">{hhmm(new Date(e.at))}</Text>
                    <Text className="xp-chip">+{e.amount}</Text>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ol>
          )}
        </VStack>
      </Card>

      <UpNext />

      <VStack gap={2} aria-label="Achievements">
        <HStack gap={2} vAlign="center">
          <StackItem size="fill">
            <Text type="label" color="secondary">Achievements</Text>
          </StackItem>
          <Link href="/character">
            <Text type="supporting" color="secondary">
              {unlocked.length}/{ACHIEVEMENTS.length}
            </Text>
          </Link>
        </HStack>
        <HStack gap={2} vAlign="center">
          {unlocked.slice(0, 4).map((a) => (
            <Tooltip key={a.id} content={`${a.name} · ${a.unlock}`}>
              <Badge rarity={a.rarity} size={40} glyph={a.name[0]} />
            </Tooltip>
          ))}
          {unlocked.length === 0 && <Text color="secondary">First Blood is one task away.</Text>}
        </HStack>
      </VStack>

      <Card padding={3} className="companion" aria-label="Companion" style={{ marginTop: "auto" }}>
        <HStack gap={3} vAlign="center">
          <Pip state={companion} size={56} key={companion} />
          <VStack gap={0.5}>
            <Text weight="semibold">Pip</Text>
            <Text>{pipLine()}</Text>
            <Text type="supporting" color="secondary">{status}</Text>
          </VStack>
        </HStack>
      </Card>
    </VStack>
  );
}
