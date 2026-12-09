"use client";

/** Compact sheets over the canvas: lesson log (30-second form), Plan my day, Settings. */
import { Fragment, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { signOut } from "firebase/auth";
import { auth } from "@/lib/firebase/client";
import { useAuth } from "@/lib/firebase/AuthContext";
import { useHub, resetStore, storeMode } from "@/lib/hub/store";
import * as A from "@/lib/hub/actions";
import { isFocus, XP } from "@/lib/hub/game";
import { demoSeed } from "@/lib/hub/seed";
import { addDays, isEvening, relDay, today, weekStart } from "@/lib/hub/util";
import { Select, Segmented, Sheet } from "./ui";
import { CaretDown, CaretUp, Plus } from "@phosphor-icons/react";
import { bindings, comboOf, KEY_ACTIONS, prettyCombo } from "@/lib/hub/keys";
import { PACKS, sfx } from "@/lib/hub/sound";
import { DEFAULT_LOOK, PRESETS, type Look } from "@/lib/hub/look";
import { toast } from "@/lib/hub/fx";
import { CoverPicker, IconPicker, SWATCHES, coverCss } from "./Customize";
import { useArea } from "./Shell";
import { taskColor } from "./TaskRow";
import { VStack, HStack, StackItem } from "@astryxdesign/core/Layout";
import { Text } from "@astryxdesign/core/Text";
import { Card } from "@astryxdesign/core/Card";
import { Grid } from "@astryxdesign/core/Grid";
import { Button } from "@astryxdesign/core/Button";
import { IconButton } from "@astryxdesign/core/IconButton";
import { ToggleButton } from "@astryxdesign/core/ToggleButton";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Slider } from "@astryxdesign/core/Slider";
import { Divider } from "@astryxdesign/core/Divider";

export function PlanDaySheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useHub();
  const { match } = useArea();
  const t0 = today();
  const tmr = addDays(t0, 1);
  // From 17:00 (until the 04:00 rollover) the sheet plans tomorrow: the evening is when the plan gets made.
  const [day, setDay] = useState(t0);
  const [picked, setPicked] = useState<string[]>([]);
  const [over, setOver] = useState<"pool" | "today" | null>(null);
  useEffect(() => {
    if (open) setDay(isEvening() ? tmr : t0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  useEffect(() => {
    if (open) setPicked(s.tasks.filter((t) => isFocus(t, day) && (day === t0 || t.scheduled !== t0)).sort((a, b) => a.priority - b.priority).map((t) => t.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, day]);
  const weekEnd = addDays(weekStart(), 6);
  // "Due soon" = everything you said needs doing by tomorrow or by the end of this week.
  const soon = (t: (typeof s.tasks)[number]) => [t.due, t.scheduled].some((d) => d != null && d <= (weekEnd > tmr ? weekEnd : tmr));
  const pool = useMemo(
    () =>
      s.tasks
        .filter((t) => !t.archivedAt && (t.status === "inbox" || t.status === "next" || t.status === "doing") && !picked.includes(t.id) && match(t.areaId))
        .sort((a, b) => Number(soon(b)) - Number(soon(a)) || (a.due ?? a.scheduled ?? "9").localeCompare(b.due ?? b.scheduled ?? "9") || a.priority - b.priority),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [s.tasks, picked, match, weekEnd, tmr]
  );
  const soonCount = pool.filter(soon).length;
  const chosen = picked.map((id) => s.tasks.find((t) => t.id === id)).filter(Boolean) as typeof s.tasks;
  const est = chosen.reduce((a, t) => a + (t.estimate ?? 0), 0);

  const Row = ({ t, side }: { t: (typeof s.tasks)[number]; side: "pool" | "today" }) => (
    <button
      draggable
      onDragStart={(e) => e.dataTransfer.setData("text/plain", t.id)}
      className="ev-card"
      style={{ "--c": taskColor(s, t) } as CSSProperties}
      onClick={() => setPicked((p) => (side === "pool" ? [...p, t.id] : p.filter((x) => x !== t.id)))}
    >
      <HStack gap={2} vAlign="center">
        <StackItem size="fill" style={{ minWidth: 0 }}>
          <Text className="truncate" style={{ display: "block" }}>{t.title}</Text>
        </StackItem>
        <Text type="supporting" color="secondary" style={{ whiteSpace: "nowrap", flex: "none" }}>
          P{t.priority}
          {t.due ? ` · due ${relDay(t.due).toLowerCase()}` : t.scheduled ? ` · ${relDay(t.scheduled).toLowerCase()}` : ""}
          {t.status === "inbox" ? " · Inbox" : ""}
        </Text>
      </HStack>
    </button>
  );
  const drop = (side: "pool" | "today") => ({
    onDragOver: (e: React.DragEvent) => (e.preventDefault(), setOver(side)),
    onDragLeave: () => setOver(null),
    onDrop: (e: React.DragEvent) => {
      const id = e.dataTransfer.getData("text/plain");
      setOver(null);
      setPicked((p) => (side === "today" ? (p.includes(id) ? p : [...p, id]) : p.filter((x) => x !== id)));
    },
  });

  return (
    <Sheet open={open} onClose={onClose} wide label={day === t0 ? "Plan today" : "Plan tomorrow"}>
      <HStack gap={4} vAlign="start">
        <StackItem size="fill">
          <Text color="secondary">Drag or click tasks in. Keep it to 7. Everything due by the end of this week is at the top. A plan made the night before earns +{XP.plan} XP and counts for tomorrow’s streak.</Text>
        </StackItem>
        <StackItem size="static">
          <Segmented label="Day" size="sm" value={day} onChange={setDay} options={[{ value: t0, label: "Today" }, { value: tmr, label: "Tomorrow" }]} />
        </StackItem>
      </HStack>
      <Grid columns={{ minWidth: 260, max: 2, repeat: "fit" }} gap={3}>
        <VStack gap={2}>
          <Text type="label" color="secondary">Due this week · {soonCount}</Text>
          <section className="week-col plan-col" data-over={over === "pool"} {...drop("pool")}>
            {pool.map((t, i) => (
              <Fragment key={t.id}>
                {i === soonCount && <Text type="label" color="secondary">Everything else</Text>}
                <Row t={t} side="pool" />
              </Fragment>
            ))}
            {pool.length === 0 && <Text color="secondary">Nothing left to pull in.</Text>}
          </section>
        </VStack>
        <VStack gap={2}>
          <HStack gap={2}>
            <StackItem size="fill">
              <Text type="label" color="secondary">{day === t0 ? "Today" : "Tomorrow"} · {chosen.length}/7</Text>
            </StackItem>
            <Text type="supporting" color="secondary">{Math.round(est / 6) / 10}h estimated</Text>
          </HStack>
          <section className="week-col plan-col" data-over={over === "today"} data-full={chosen.length > 7 || undefined} {...drop("today")}>
            {chosen.map((t) => (
              <Row key={t.id} t={t} side="today" />
            ))}
            {chosen.length === 0 && <Text color="secondary">Drop tasks here.</Text>}
          </section>
        </VStack>
      </Grid>
      <HStack gap={2} vAlign="center">
        <StackItem size="fill">{chosen.length > 7 && <Text color="secondary">More than 7 — Today will show the top 7.</Text>}</StackItem>
        <Button variant="ghost" label="Cancel" onClick={onClose} />
        <Button
          variant="primary"
          label={day === t0 ? "Set today’s focus" : "Set tomorrow’s focus"}
          onClick={() => {
            A.planDay(picked, day);
            onClose();
          }}
        />
      </HStack>
    </Sheet>
  );
}

/** Label on the left, control on the right: the settings form row. */
const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <HStack gap={4} vAlign="center" wrap="wrap">
    <Text style={{ width: "calc(var(--spacing-12) * 3)", flex: "none" }}>{label}</Text>
    {children}
  </HStack>
);

export function SettingsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useHub();
  const { user } = useAuth();
  const [tab, setTab] = useState<"general" | "look" | "areas" | "keys" | "sound">("general");
  return (
    <Sheet open={open} onClose={onClose} wide label="Settings">
      <Segmented label="Settings section" size="sm" value={tab} onChange={setTab} options={[{ value: "general", label: "General" }, { value: "look", label: "Appearance" }, { value: "sound", label: "Sound" }, { value: "areas", label: "Areas" }, { value: "keys", label: "Keys" }]} />
      <VStack gap={4} minHeight={380}>
        {tab === "general" && (
          <>
            <HStack gap={4} vAlign="center">
              <AvatarPicker />
              <StackItem size="fill">
                <TextInput label="Your name" width="100%" value={s.settings.ownerName} onChange={(v) => A.setSettings({ ownerName: v })} />
              </StackItem>
            </HStack>
            <Field label="Rest day">
              <Select aria-label="Rest day" style={{ width: 200 }} value={s.settings.restDay} onChange={(e) => A.setSettings({ restDay: Number(e.target.value) })}>
                {["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].map((d, i) => (
                  <option key={d} value={i}>
                    {d}
                  </option>
                ))}
              </Select>
            </Field>
            <Divider />
            <HStack gap={2} vAlign="center">
              <StackItem size="fill">
                <Text color="secondary">{storeMode() === "demo" ? "You’re looking at demo data. Nothing here touches the live app." : `Signed in as ${user?.email}. Everything saves to your database and syncs across devices.`}</Text>
              </StackItem>
              <StackItem size="static">
                {storeMode() === "demo" && <Button size="sm" variant="secondary" label="Reset demo" onClick={() => (resetStore(demoSeed), onClose())} />}
                {user && <Button size="sm" variant="secondary" label="Sign out" onClick={() => signOut(auth).then(() => location.assign("/login"))} />}
              </StackItem>
            </HStack>
          </>
        )}
        {tab === "look" && <LookEditor />}
        {tab === "areas" && <AreasEditor />}
        {tab === "keys" && <KeysEditor />}
        {tab === "sound" && (
          <>
            <Field label="Sound effects">
              <Segmented label="Sound" size="sm" value={s.settings.sound ? "on" : "off"} onChange={(v) => A.setSettings({ sound: v === "on" })} options={[{ value: "on", label: "On" }, { value: "off", label: "Off" }]} />
            </Field>
            <Field label="Sound pack">
              <Segmented label="Sound pack" size="sm" value={s.settings.soundPack ?? "soft"} onChange={(v) => (A.setSettings({ soundPack: v }), setTimeout(sfx.check, 0))} options={(Object.keys(PACKS) as (keyof typeof PACKS)[]).map((k) => ({ value: k, label: PACKS[k].label }))} />
            </Field>
            <Field label="Click sounds">
              <Segmented label="Click sounds" size="sm" value={s.settings.clickSounds === false ? "off" : "on"} onChange={(v) => A.setSettings({ clickSounds: v === "on" })} options={[{ value: "on", label: "Every click" }, { value: "off", label: "Rewards only" }]} />
            </Field>
            <Field label="Volume">
              <Slider label="Volume" isLabelHidden width={240} min={0} max={1} step={0.05} value={s.settings.volume} formatValue={(v) => `${Math.round(v * 100)}%`} valueDisplay="text" onChange={(v: number) => A.setSettings({ volume: v })} onChangeEnd={() => sfx.check()} isDisabled={!s.settings.sound} />
            </Field>
            <VStack gap={2}>
              <Text type="label">Preview</Text>
              <HStack gap={2} wrap="wrap">
                {(
                  [
                    ["tap", "Click"],
                    ["nav", "Navigate"],
                    ["toggle", "Toggle"],
                    ["primary", "Primary"],
                    ["check", "Complete"],
                    ["open", "Open panel"],
                    ["page", "Page change"],
                    ["step", "Keyboard step"],
                    ["xp", "XP"],
                    ["levelup", "Level up"],
                    ["achievement", "Achievement"],
                  ] as const
                ).map(([k, l]) => (
                  <Button key={k} size="sm" variant="secondary" label={l} data-sound="none" onClick={() => sfx[k]()} />
                ))}
              </HStack>
            </VStack>
            <Text type="supporting" color="secondary">Every cue is synthesized on the fly and mixed low; a pack reshapes all of them the same way. Rewards only keeps level-ups, XP and achievements and silences clicks and page changes.</Text>
          </>
        )}
      </VStack>
    </Sheet>
  );
}

/** Appearance: every choice compiles into the Astryx theme (lib/hub/look.ts), so it reaches every component. */
function LookEditor() {
  const s = useHub();
  const look: Look = { ...DEFAULT_LOOK, ...s.settings.look };
  const set = (patch: Partial<Look>) => A.setSettings({ look: { ...look, ...patch } });
  const preset = PRESETS.find((p) => p.id === look.preset) ?? PRESETS[0];
  return (
    <>
      <Field label="Mode">
        <Segmented label="Mode" size="sm" value={s.settings.theme} onChange={(v) => A.setSettings({ theme: v })} options={[{ value: "system", label: "System" }, { value: "light", label: "Light" }, { value: "dark", label: "Dark" }]} />
      </Field>
      <Field label="Colour">
        <HStack gap={1.5} wrap="wrap" vAlign="center">
          {PRESETS.map((p) => (
            <button key={p.id} className="swatch swatch-lg" title={p.label} aria-label={p.label} aria-pressed={!look.accent && look.preset === p.id} style={{ background: p.accent }} onClick={() => set({ preset: p.id, accent: undefined })} />
          ))}
          <label className="swatch swatch-lg swatch-custom" title="Your own colour" data-pressed={!!look.accent}>
            <input type="color" value={look.accent ?? preset.accent} onChange={(e) => set({ accent: e.target.value.toUpperCase() })} aria-label="Your own colour" />
          </label>
          <Text type="supporting" color="secondary">{look.accent ? `Your colour on ${preset.label}` : preset.label}</Text>
        </HStack>
      </Field>
      <Field label="Text size">
        <Segmented label="Text size" size="sm" value={String(look.text)} onChange={(v) => set({ text: Number(v) as Look["text"] })} options={[{ value: "13", label: "Small" }, { value: "14", label: "Default" }, { value: "15", label: "Large" }, { value: "16", label: "Larger" }, { value: "17", label: "Largest" }]} />
      </Field>
      <Field label="Density">
        <Segmented label="Density" size="sm" value={look.density} onChange={(density) => set({ density })} options={[{ value: "compact", label: "Compact" }, { value: "default", label: "Default" }, { value: "roomy", label: "Roomy" }]} />
      </Field>
      <Field label="Corners">
        <Segmented label="Corners" size="sm" value={look.corners} onChange={(corners) => set({ corners })} options={[{ value: "square", label: "Square" }, { value: "soft", label: "Soft" }, { value: "round", label: "Round" }, { value: "pill", label: "Pill" }]} />
      </Field>
      <Field label="Motion">
        <Segmented label="Motion" size="sm" value={look.motion} onChange={(motion) => set({ motion })} options={[{ value: "snappy", label: "Snappy" }, { value: "lively", label: "Lively" }, { value: "calm", label: "Calm" }, { value: "off", label: "Off" }]} />
      </Field>
      <Field label="Celebrations">
        <Segmented label="Celebrations" size="sm" value={s.settings.game} onChange={(v) => A.setSettings({ game: v })} options={[{ value: "full", label: "Full" }, { value: "subtle", label: "Subtle" }, { value: "off", label: "Off" }]} />
      </Field>
      <HStack gap={2} vAlign="center">
        <StackItem size="fill">
          <Text type="supporting" color="secondary">Applies everywhere at once and follows you to every device. Motion Off also stops confetti; Celebrations Off hides the Dock and every reward.</Text>
        </StackItem>
        <StackItem size="static">
          <Button size="sm" variant="ghost" label="Reset appearance" isDisabled={!s.settings.look} onClick={() => A.setSettings({ look: undefined })} />
        </StackItem>
      </HStack>
    </>
  );
}

function AvatarPicker() {
  const s = useHub();
  return (
    <VStack hAlign="center" gap={1.5}>
      <figure className="avatar avatar-lg" style={{ margin: 0, width: 64, height: 64, background: coverCss(s.settings.avatar) ?? "var(--color-background-muted)" }}>
        {!s.settings.avatar && s.settings.ownerName.slice(0, 1)}
      </figure>
      <CoverPicker compact value={s.settings.avatar} onChange={(v) => A.setSettings({ avatar: v })} height={0} />
    </VStack>
  );
}

function AreasEditor() {
  const s = useHub();
  const [name, setName] = useState("");
  const areas = [...s.areas].filter((a) => !a.archivedAt).sort((a, b) => a.sort - b.sort);
  return (
    <VStack gap={2}>
      <Text type="supporting" color="secondary">Areas are yours to shape: rename, recolour, reorder, or hide one you’re not using. Hidden areas keep their records.</Text>
      {areas.map((a, i) => (
        <Card key={a.id} variant="muted" padding={2} style={{ opacity: a.active ? 1 : 0.55 }}>
          <HStack gap={2} vAlign="center">
            <IconPicker icon={a.icon} color={a.color} size={34} onIcon={(icon) => A.updateArea(a.id, { icon })} onColor={(color) => A.updateArea(a.id, { color })} label={`Icon and colour for ${a.name}`} />
            <StackItem size="fill">
              <TextInput label="Area name" isLabelHidden size="sm" width="100%" value={a.name} onChange={(v) => A.updateArea(a.id, { name: v })} />
            </StackItem>
            <IconButton size="sm" variant="ghost" label="Move up" icon={<CaretUp />} isDisabled={i === 0} onClick={() => A.moveArea(a.id, -1)} />
            <IconButton size="sm" variant="ghost" label="Move down" icon={<CaretDown />} isDisabled={i === areas.length - 1} onClick={() => A.moveArea(a.id, 1)} />
            <ToggleButton size="sm" label={a.active ? "Hide" : "Show"} isPressed={!a.active} onPressedChange={() => A.updateArea(a.id, { active: !a.active })} />
          </HStack>
        </Card>
      ))}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          A.addArea(name.trim(), SWATCHES[areas.length % SWATCHES.length]);
          setName("");
        }}
      >
        <HStack gap={2} vAlign="center">
          <StackItem size="fill">
            <TextInput label="New area" isLabelHidden width="100%" placeholder="New area — e.g. Fitness, Side project" value={name} onChange={setName} />
          </StackItem>
          <Button type="submit" variant="secondary" icon={<Plus />} label="Add area" isDisabled={!name.trim()} />
        </HStack>
      </form>
    </VStack>
  );
}
function KeysEditor() {
  const s = useHub();
  const [rec, setRec] = useState<string | null>(null);
  const keys = bindings(s.settings.keys);
  useEffect(() => {
    if (!rec) return;
    const k = (e: KeyboardEvent) => {
      if (["Shift", "Control", "Alt", "Meta"].includes(e.key)) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape") return setRec(null);
      const combo = comboOf(e);
      if (/^(Arrow|Enter|Tab|[0-9]$)/.test(combo) || (s.settings.navKeys === "wasd" && /^[wasd]$/.test(combo))) {
        toast("That key is reserved for navigation");
        return setRec(null);
      }
      // A combo belongs to one action: whoever had it gets their default back (or nothing if that clashes too).
      const next = { ...s.settings.keys, [rec]: combo };
      for (const a of KEY_ACTIONS) if (a.id !== rec && bindings(next)[a.id] === combo) next[a.id] = "";
      A.setSettings({ keys: next });
      sfx.toggle();
      setRec(null);
    };
    window.addEventListener("keydown", k, true);
    return () => window.removeEventListener("keydown", k, true);
  }, [rec, s.settings.keys, s.settings.navKeys]);
  return (
    <VStack gap={3}>
      <Field label="Move selector">
        <Segmented label="Navigation keys" size="sm" value={s.settings.navKeys} onChange={(v) => A.setSettings({ navKeys: v })} options={[{ value: "arrows", label: "Arrow keys" }, { value: "wasd", label: "Arrows + WASD" }]} />
      </Field>
      <Text type="supporting" color="secondary">Enter clicks the selected item · 1–9 jump to sidebar modules · Esc clears. Click a shortcut below and press the new keys.</Text>
      <Grid columns={{ minWidth: 260, max: 2, repeat: "fit" }} gap={1}>
        {KEY_ACTIONS.map((a) => (
          <HStack key={a.id} gap={2} vAlign="center">
            <StackItem size="fill">
              <Text>{a.label}</Text>
            </StackItem>
            <ToggleButton size="sm" label={rec === a.id ? "Press keys…" : keys[a.id] ? prettyCombo(keys[a.id]) : "—"} isPressed={rec === a.id} onPressedChange={() => setRec(rec === a.id ? null : a.id)} data-sound="none" />
          </HStack>
        ))}
      </Grid>
      <HStack hAlign="end">
        <Button size="sm" variant="ghost" label="Reset to defaults" onClick={() => A.setSettings({ keys: {} })} />
      </HStack>
    </VStack>
  );
}
