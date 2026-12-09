"use client";

/**
 * Phone chrome (Feature Spec §3: mobile shows Today, Inbox, Tasks, Academy
 * and More). Bottom tab bar within thumb reach, a floating "+" so capture is
 * one tap from anywhere, and the Player Dock folded into a chip that opens
 * as a sheet.
 */
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "motion/react";
import type { CSSProperties } from "react";
import { Sun, Tray, CheckSquare, GraduationCap, DotsThreeCircle, Plus, Target, Wallet, Books, GearSix, MagnifyingGlass, UserCircle, SignIn, PlugsConnected, Megaphone, Brain, FilmSlate } from "@phosphor-icons/react";
import { useHub } from "@/lib/hub/store";
import { useLive } from "@/lib/hub/live";
import * as A from "@/lib/hub/actions";
import { levelFromXp, xpByArea } from "@/lib/hub/game";
import { useOpenQuestions } from "./BrainMessages";
import Dock, { usePlayer } from "./Dock";
import { LevelRing } from "./game";
import { AreaDot, Sheet, spring } from "./ui";
import { VStack, HStack, StackItem } from "@astryxdesign/core/Layout";
import { Text } from "@astryxdesign/core/Text";
import { Grid } from "@astryxdesign/core/Grid";
import { Button } from "@astryxdesign/core/Button";
import { ClickableCard } from "@astryxdesign/core/ClickableCard";
import { ToggleButton } from "@astryxdesign/core/ToggleButton";

const TABS = [
  { href: "/today", label: "Today", icon: Sun },
  { href: "/inbox", label: "Inbox", icon: Tray },
  { href: "/tasks", label: "Tasks", icon: CheckSquare },
  { href: "/academy", label: "Academy", icon: GraduationCap },
];

const MORE = [
  { href: "/goals", label: "Goals", icon: Target },
  { href: "/finance", label: "Finance", icon: Wallet },
  { href: "/library", label: "Library", icon: Books },
  { href: "/marketing", label: "Marketing", icon: Megaphone },
  { href: "/content", label: "Content", icon: FilmSlate },
  { href: "/connections", label: "Connections", icon: PlugsConnected },
  { href: "/brain", label: "Brain", icon: Brain },
  { href: "/character", label: "Character", icon: UserCircle },
];

export function TabBar({ onMore, moreOpen }: { onMore: () => void; moreOpen: boolean }) {
  const path = usePathname() ?? "";
  const s = useHub();
  const inbox = s.tasks.filter((t) => t.status === "inbox" && !t.archivedAt).length;
  const questions = useOpenQuestions();
  const onTab = TABS.some((t) => path.startsWith(t.href));
  const items = [...TABS.map((t) => ({ ...t, active: !moreOpen && path.startsWith(t.href) })), { href: "", label: "More", icon: DotsThreeCircle, active: moreOpen || !onTab }];
  return (
    <nav className="tabbar" aria-label="Primary">
      {items.map((t) => {
        const I = t.icon;
        const inner = (
          <>
            {t.active && <motion.span layoutId="tab-pill" className="tab-pill" transition={spring.ui} />}
            <span className="tab-icon">
              <I size={24} weight={t.active ? "fill" : "regular"} />
              {t.href === "/inbox" && inbox > 0 && <span className="tab-badge">{inbox}</span>}
              {t.label === "More" && questions > 0 && <span className="tab-badge">{questions}</span>}
            </span>
            <span className="tab-label">{t.label}</span>
          </>
        );
        return t.href ? (
          <Link key={t.label} href={t.href} className="tab" aria-current={t.active ? "page" : undefined} data-sound="nav">
            {inner}
          </Link>
        ) : (
          <button key={t.label} className="tab" aria-expanded={moreOpen} onClick={onMore} data-sound="nav">
            {inner}
          </button>
        );
      })}
    </nav>
  );
}

export function Fab({ onClick, hidden }: { onClick: () => void; hidden: boolean }) {
  return (
    <motion.button
      className="fab"
      aria-label="Quick add"
      onClick={onClick}
      animate={{ scale: hidden ? 0.6 : 1, opacity: hidden ? 0 : 1 }}
      transition={spring.ui}
      style={{ pointerEvents: hidden ? "none" : "auto" }}
      whileTap={{ scale: 0.9 }}
      data-sound="primary"
    >
      <Plus size={26} weight="bold" />
    </motion.button>
  );
}

/** Level, always visible on phones (Design Guide §1: the player is always present). */
export function PlayerChip({ onClick }: { onClick: () => void }) {
  const p = usePlayer();
  return (
    <button className="player-chip" onClick={onClick} aria-label={`Level ${p.level}`}>
      <span id="dock-xp" style={{ display: "contents" }}>
        <LevelRing pct={p.pct} level={p.level} size={30} stroke={3} />
      </span>
    </button>
  );
}

export function PlayerSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} label="Player">
      <section className="dock-in-sheet">
        <Dock rail={false} />
      </section>
    </Sheet>
  );
}

export function MoreSheet({ open, onClose, onSearch, onSettings }: { open: boolean; onClose: () => void; onSearch: () => void; onSettings: () => void }) {
  const s = useHub();
  const live = useLive();
  const router = useRouter();
  const path = usePathname() ?? "";
  const areaXp = xpByArea(s.game.xp);
  const questions = useOpenQuestions();
  const areas = s.areas.filter((a) => a.active && !a.archivedAt).sort((a, b) => a.sort - b.sort);
  const go = (href: string) => {
    onClose();
    router.push(href);
  };
  return (
    <Sheet open={open} onClose={onClose} label="More">
      <Button variant="secondary" size="lg" icon={<MagnifyingGlass />} label="Search everything" onClick={() => (onClose(), onSearch())} />
      <Grid columns={3} gap={2}>
        {MORE.map((m) => {
          const I = m.icon;
          const on = path.startsWith(m.href);
          return (
            <ClickableCard key={m.href} label={m.label} variant={on ? "yellow" : "muted"} padding={3} onClick={() => go(m.href)} data-sound="nav">
              <VStack gap={1} hAlign="center">
                <I size={26} weight={on ? "fill" : "duotone"} />
                <Text type="supporting" weight="medium">
                  {m.label}
                  {m.href === "/brain" && questions > 0 ? ` (${questions})` : ""}
                </Text>
              </VStack>
            </ClickableCard>
          );
        })}
      </Grid>
      <Text type="label" color="secondary">Area filter</Text>
      <HStack gap={2} wrap="wrap">
        <ToggleButton label="All areas" isPressed={s.ui.area === "all"} onPressedChange={() => A.setUi({ area: "all" })} />
        {areas.map((a) => (
          <ToggleButton key={a.id} icon={<AreaDot area={a} />} label={`${a.name} · Lv ${levelFromXp(areaXp[a.id] ?? 0).level}`} isPressed={s.ui.area === a.id} onPressedChange={() => A.setUi({ area: s.ui.area === a.id ? "all" : a.id })} />
        ))}
      </HStack>
      <HStack gap={2}>
        {live.mode === "demo" && (
          <StackItem size="fill">
            <Button variant="secondary" icon={<SignIn />} label="Sign in for live data" href="/login" as={Link} onClick={onClose} width="100%" />
          </StackItem>
        )}
        <StackItem size="fill">
          <Button variant="secondary" icon={<GearSix />} label="Settings" onClick={() => (onClose(), onSettings())} width="100%" />
        </StackItem>
      </HStack>
    </Sheet>
  );
}
