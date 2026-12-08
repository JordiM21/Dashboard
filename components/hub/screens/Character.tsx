"use client";

/** Character sheet (§8, §10): level ring large, area stats, XP per week, achievement wall, longest streak. */
import { useMemo, type CSSProperties } from "react";
import { useHub } from "@/lib/hub/store";
import { ACHIEVEMENTS, levelFromXp, xpByArea, streak, totalXp } from "@/lib/hub/game";
import { addDays, dayOf, formatDateDMY, weekStart } from "@/lib/hub/util";
import { Toolbar, useShell } from "../Shell";
import { Badge, Flame, LevelRing } from "../game";
import { Fade, Pip } from "../ui";
import { coverCss } from "../Customize";
import { VStack, HStack, StackItem } from "@astryxdesign/core/Layout";
import { Heading, Text } from "@astryxdesign/core/Text";
import { Card } from "@astryxdesign/core/Card";
import { Grid } from "@astryxdesign/core/Grid";
import { Token } from "@astryxdesign/core/Token";
import { Divider } from "@astryxdesign/core/Divider";
import { PillBars } from "./Goals";

export default function Character() {
  const s = useHub();
  const { mobile } = useShell();
  const total = totalXp(s.game.xp);
  const lv = levelFromXp(total);
  const st = streak(s);
  const areaXp = xpByArea(s.game.xp);
  const weeks = useMemo(() => {
    const cur = weekStart();
    return Array.from({ length: 8 }, (_, i) => {
      const w = addDays(cur, -7 * (7 - i));
      const end = addDays(w, 7);
      return { label: formatDateDMY(w).slice(0, 5), value: s.game.xp.filter((e) => dayOf(e.at) >= w && dayOf(e.at) < end).reduce((a, e) => a + e.amount, 0) };
    });
  }, [s.game.xp]);
  const maxArea = Math.max(1, ...Object.values(areaXp));

  return (
    <>
      <Toolbar areas={false} title="Character" />
      <Fade>
        <VStack gap={mobile ? 4 : 6} padding={mobile ? 4 : 8} maxWidth={1280}>
          <Grid columns={{ minWidth: 320, max: 2, repeat: "fit" }} gap={4}>
            <Card padding={8}>
              <VStack gap={4} hAlign="center">
                <LevelRing pct={lv.pct} level={lv.level} size={200} stroke={12}>
                  <VStack hAlign="center" gap={0}>
                    {s.settings.avatar ? <figure className="avatar" style={{ width: 84, height: 84, margin: 0, background: coverCss(s.settings.avatar) }} /> : <Pip state={st.atRisk ? "sleepy" : "idle"} size={84} />}
                    <Text type="label" color="secondary">Level</Text>
                    <Heading level={2} type="display-1">{lv.level}</Heading>
                  </VStack>
                </LevelRing>
                <Heading level={1} type="display-3">{s.settings.ownerName}</Heading>
                <Text color="secondary">
                  {total.toLocaleString()} XP total · {(lv.need - lv.into).toLocaleString()} XP to level {lv.level + 1}
                </Text>
                <HStack gap={6}>
                  <VStack hAlign="center" gap={0}>
                    <HStack gap={1} vAlign="center">
                      <Flame live={st.current >= 3} />
                      <Text className="streak-num">{st.current}</Text>
                    </HStack>
                    <Text type="supporting" color="secondary">current streak</Text>
                  </VStack>
                  <VStack hAlign="center" gap={0}>
                    <Text className="streak-num" style={{ color: "var(--gold)" }}>{st.longest}</Text>
                    <Text type="supporting" color="secondary">longest streak</Text>
                  </VStack>
                </HStack>
              </VStack>
            </Card>
            <Card padding={5}>
              <VStack gap={4}>
                <Heading level={3}>Area stats</Heading>
                <VStack gap={3}>
                  {s.areas.map((a) => {
                    const x = areaXp[a.id] ?? 0;
                    const l = levelFromXp(x);
                    return (
                      <HStack key={a.id} gap={3} vAlign="center">
                        <Text style={{ width: "calc(var(--spacing-12) * 2)", flex: "none" }}>{a.name}</Text>
                        <Token label={`Lv ${l.level}`} />
                        <StackItem size="fill">
                          <figure className="progress" style={{ height: "var(--spacing-2-5, 10px)", margin: 0 }}>
                            <i style={{ width: `${(x / maxArea) * 100}%`, background: a.color } as CSSProperties} />
                          </figure>
                        </StackItem>
                        <Text type="supporting" color="secondary" style={{ width: "calc(var(--spacing-12) * 1.5)", flex: "none", textAlign: "right" }}>
                          {x.toLocaleString()} XP
                        </Text>
                      </HStack>
                    );
                  })}
                </VStack>
                <Divider />
                <Heading level={3}>XP per week</Heading>
                <PillBars data={weeks} fmt={(n) => `${n} XP`} kind="xp" />
              </VStack>
            </Card>
          </Grid>
          <Card padding={5}>
            <VStack gap={4}>
              <HStack gap={2} vAlign="center">
                <StackItem size="fill">
                  <Heading level={3}>Achievements</Heading>
                </StackItem>
                <Text type="supporting" color="secondary">
                  {ACHIEVEMENTS.filter((a) => s.game.unlocked[a.id]).length}/{ACHIEVEMENTS.length}
                </Text>
              </HStack>
              <Grid columns={{ minWidth: 240, max: 4, repeat: "fill" }} gap={3}>
                {ACHIEVEMENTS.map((a) => {
                  const at = s.game.unlocked[a.id];
                  const prog = a.id === "zero-inbox" ? s.game.inboxZeroDays.length : a.id === "iron-streak" ? st.longest : null;
                  return (
                    <Card key={a.id} variant="muted" padding={3}>
                      <HStack gap={3} vAlign="center">
                        <Badge rarity={a.rarity} locked={!at} size={52} glyph={a.name[0]} />
                        <VStack gap={0.5} style={{ minWidth: 0 }}>
                          <Text weight="semibold">{a.name}</Text>
                          <Text type="supporting" color="secondary">{a.unlock}</Text>
                          <Text type="supporting" color={at ? "accent" : "disabled"}>
                            {at ? `Unlocked ${formatDateDMY(at)}` : prog != null ? `${Math.min(prog, a.goal)}/${a.goal}` : a.rarity}
                          </Text>
                        </VStack>
                      </HStack>
                    </Card>
                  );
                })}
              </Grid>
            </VStack>
          </Card>
        </VStack>
      </Fade>
    </>
  );
}
