"use client";

/**
 * Marketing: the playbook. What Jordi says from first contact to the first classes, stored as two-sided
 * conversations (same bubbles as the Brain thread) so the answer never changes, and copied in one click.
 * "First days of class" holds plans instead: ordered steps tied to a Library folder. Model: lib/hub/marketing.ts.
 */
import { useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import NextLink from "next/link";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowLeft, ArrowUp, Check, Copy, DotsThree, FileText, Folder, PencilSimple, Plus } from "@phosphor-icons/react";
import { useHub } from "@/lib/hub/store";
import { useLive } from "@/lib/hub/live";
import * as A from "@/lib/hub/actions";
import { announce, toast } from "@/lib/hub/fx";
import { copyText, isPlan, searchText, stageLabel, STAGES, starterScripts } from "@/lib/hub/marketing";
import { sfx } from "@/lib/hub/sound";
import { uid } from "@/lib/hub/util";
import type { PlanStep, Script, ScriptMessage, ScriptStage } from "@/lib/hub/types";
import { Toolbar } from "../Shell";
import { Empty, Fade, IconByName, Segmented, useDropdown } from "../ui";
import { VStack, HStack, StackItem } from "@astryxdesign/core/Layout";
import { Heading, Text } from "@astryxdesign/core/Text";
import { Card } from "@astryxdesign/core/Card";
import { Button } from "@astryxdesign/core/Button";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Icon } from "@astryxdesign/core/Icon";
import { Link } from "@astryxdesign/core/Link";
import { TextInput } from "@astryxdesign/core/TextInput";
import { TextArea } from "@astryxdesign/core/TextArea";

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const arrive = { initial: { opacity: 0, y: 14, scale: 0.92 }, animate: { opacity: 1, y: 0, scale: 1 }, transition: { type: "spring", stiffness: 420, damping: 28 } } as const;

/** Moves one entry of a list up or down; a no-op at the ends. */
function shift<T>(xs: T[], i: number, by: -1 | 1): T[] {
  const j = i + by;
  if (j < 0 || j >= xs.length) return xs;
  const next = [...xs];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

function CopyBtn({ text, label = "Copy", what = "message", primary }: { text: string; label?: string; what?: string; primary?: boolean }) {
  const [done, setDone] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const run = () =>
    navigator.clipboard.writeText(text).then(
      () => {
        sfx.primary();
        announce(`Copied ${what}`);
        setDone(true);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setDone(false), 1400);
      },
      () => toast("Couldn’t copy. Select the text instead.")
    );
  const icon = done ? <Check weight="bold" /> : <Copy />;
  if (!label) return <IconButton className="mk-copy" data-done={done} size="sm" variant="ghost" label={`Copy ${what}`} tooltip={`Copy ${what}`} icon={icon} isDisabled={!text} data-sound="none" onClick={run} />;
  return <Button className={primary ? undefined : "mk-copy"} data-done={done} size="sm" variant={primary ? "primary" : "ghost"} icon={icon} label={done ? "Copied" : label} isDisabled={!text} data-sound="none" onClick={run} />;
}

export default function Marketing() {
  const s = useHub();
  const params = useSearchParams();
  const drop = useDropdown();
  const [sel, setSel] = useState<string | null>(params.get("open"));
  const [open, setOpen] = useState(!!params.get("open")); // mobile: the conversation replaces the list
  const [fresh, setFresh] = useState<string | null>(null); // just created: focus its title
  const [q, setQ] = useState("");

  useEffect(() => {
    const id = params.get("open");
    if (id) (setSel(id), setOpen(true));
  }, [params]);

  const scripts = useMemo(() => s.scripts.filter((x) => !x.archivedAt), [s.scripts]);
  const n = norm(q.trim());
  const shown = useMemo(() => (n ? scripts.filter((x) => norm(searchText(x)).includes(n)) : scripts), [scripts, n]);
  const current = scripts.find((x) => x.id === sel) ?? shown[0];

  const pick = (id: string) => (setSel(id), setOpen(true));
  const create = (stage: ScriptStage) => {
    const x = A.addScript({ stage, title: "", ...(stage === "first-days" ? { steps: [{ id: uid(), title: "Day 1", text: "" }] } : {}) });
    setQ("");
    setFresh(x.id);
    pick(x.id);
  };
  const newMenu = (e: MouseEvent) => drop(e, STAGES.map((g) => ({ label: g.label, onClick: () => create(g.id) })));

  return (
    <>
      <Toolbar areas={false} title="Marketing">
        <Button icon={<Plus />} label="Message" onClick={newMenu} />
      </Toolbar>
      <Fade className="canvas mk-canvas">
        {!scripts.length ? (
          <Empty text="Your sales messages live here, so every parent gets the same answer. Start from the outline: opener, price, slots, link, objections, after payment and first days of class. You write the words." action="Add the outline" onAction={() => {
            const made = starterScripts().map((x) => A.addScript(x));
            setSel(made[0].id);
          }} />
        ) : (
          <section className="mk" data-open={open}>
            <nav className="mk-nav" aria-label="Saved messages">
              <TextInput label="Search every message" isLabelHidden size="sm" width="100%" startIcon="search" type="search" placeholder="Search every message" value={q} onChange={setQ} />
              <VStack className="mk-list" gap={4}>
                {n && !shown.length && <Text type="supporting">{`Nothing says “${q.trim()}”.`}</Text>}
                {STAGES.map((g) => {
                  const here = shown.filter((x) => x.stage === g.id);
                  if (n && !here.length) return null;
                  return (
                    <VStack as="section" key={g.id} gap={0.5}>
                      <HStack gap={1} vAlign="center">
                        <StackItem size="fill">
                          <Text type="label" color="secondary">{g.label}</Text>
                        </StackItem>
                        <IconButton size="sm" variant="ghost" label={`New in ${g.label}`} tooltip={`New in ${g.label}`} icon={<Plus />} onClick={() => create(g.id)} />
                      </HStack>
                      {!here.length && <Button size="sm" variant="ghost" className="mk-hint" label={g.empty} onClick={() => create(g.id)} />}
                      {here.map((x) => {
                        const text = copyText(x);
                        return (
                          <HStack key={x.id} className="mk-row" gap={1} vAlign="center" aria-current={current?.id === x.id}>
                            <StackItem size="fill">
                              <VStack as="button" className="mk-row-main" gap={0} onClick={() => pick(x.id)}>
                                <Text weight="medium" maxLines={1}>{x.title || "Untitled"}</Text>
                                <Text type="supporting" maxLines={1}>{text.replace(/\s+/g, " ") || "Nothing written yet"}</Text>
                              </VStack>
                            </StackItem>
                            {text && <CopyBtn text={text} label="" what={x.title || "message"} />}
                          </HStack>
                        );
                      })}
                    </VStack>
                  );
                })}
              </VStack>
            </nav>
            {current && <Detail key={current.id} x={current} focusTitle={fresh === current.id} onBack={() => setOpen(false)} onDuplicate={(id) => pick(id)} />}
          </section>
        )}
      </Fade>
    </>
  );
}

function Detail({ x, focusTitle, onBack, onDuplicate }: { x: Script; focusTitle: boolean; onBack: () => void; onDuplicate: (id: string) => void }) {
  const drop = useDropdown();
  const text = copyText(x);
  const plan = isPlan(x);
  const count = x.messages.filter((m) => m.from === "me").length;
  const menu = (e: MouseEvent) =>
    drop(e, [
      // A plan's stage decides its shape, so only conversations can change stage.
      ...(plan ? [] : STAGES.filter((g) => g.id !== x.stage && g.id !== "first-days").map((g) => ({ label: `Move to ${g.label}`, onClick: () => A.updateScript(x.id, { stage: g.id }) }))),
      ...(plan ? [] : [{ sep: true, label: "" }]),
      { label: "Duplicate", onClick: () => onDuplicate(A.addScript({ stage: x.stage, title: `${x.title} (copy)`, messages: x.messages.map((m) => ({ ...m, id: uid() })), steps: x.steps.map((p) => ({ ...p, id: uid() })), folderId: x.folderId ?? null }).id) },
      { label: "Delete", danger: true, onClick: () => A.archive("scripts", x.id, `Deleted “${x.title || "Untitled"}”`) },
    ]);
  return (
    <Card padding={0} className="msgs mk-detail" aria-label={x.title || "Untitled"}>
      <HStack as="header" className="msgs-head mk-head" gap={2} vAlign="center">
        <IconButton className="mk-back" variant="ghost" label="Back to the list" icon={<ArrowLeft />} onClick={onBack} />
        <StackItem size="fill">
        <VStack gap={0}>
          <input
            ref={(el) => { if (el && focusTitle && !el.dataset.f) (el.dataset.f = "1"), el.focus(); }}
            className="input-bare headline"
            value={x.title}
            placeholder={plan ? "Name this plan" : "Name this message, e.g. Price"}
            aria-label="Title"
            onChange={(e) => A.updateScript(x.id, { title: e.target.value })}
          />
          <Text type="supporting">{stageLabel(x.stage)}</Text>
        </VStack>
        </StackItem>
        <CopyBtn primary text={text} what={x.title || "message"} label={plan ? "Copy plan" : count > 1 ? `Copy all ${count}` : "Copy"} />
        <IconButton variant="ghost" label="More" icon={<DotsThree />} onClick={menu} />
      </HStack>
      {plan ? <Plan x={x} /> : <Conversation x={x} />}
    </Card>
  );
}

function Conversation({ x }: { x: Script }) {
  const drop = useDropdown();
  const reduce = useReducedMotion();
  const [draft, setDraft] = useState("");
  const [side, setSide] = useState<ScriptMessage["from"]>("me");
  const [editing, setEditing] = useState<string | null>(null);
  const scroller = useRef<HTMLElement>(null);
  const seen = useRef(x.messages.length);

  useEffect(() => {
    // Only a new bubble scrolls: an opened script starts at its beginning.
    if (x.messages.length > seen.current) scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: reduce ? "auto" : "smooth" });
    seen.current = x.messages.length;
  }, [x.messages.length, reduce]);

  const set = (messages: ScriptMessage[]) => A.updateScript(x.id, { messages });
  const send = () => {
    const text = draft.trim();
    if (!text) return;
    set([...x.messages, { id: uid(), from: side, text }]);
    setDraft("");
    setSide("me"); // the usual next line is your answer
    sfx.primary();
  };
  const menu = (e: MouseEvent, m: ScriptMessage, i: number) => {
    const before = x.messages;
    drop(e, [
      { label: "Move up", onClick: () => set(shift(before, i, -1)) },
      { label: "Move down", onClick: () => set(shift(before, i, 1)) },
      { label: m.from === "me" ? "Make it the parent’s" : "Make it mine", onClick: () => set(before.map((y) => (y.id === m.id ? { ...y, from: m.from === "me" ? "them" : "me" } : y))) },
      { sep: true, label: "" },
      { label: "Delete", danger: true, onClick: () => (set(before.filter((y) => y.id !== m.id)), toast("Message deleted", { undo: () => set(before) })) },
    ]);
  };

  return (
    <>
      <section className="msgs-scroll" ref={scroller} role="log" aria-label="Conversation">
        {!x.messages.length ? (
          <Text className="msgs-empty" color="secondary">Write what you send. If it answers a question, add the parent’s question first with “Parent says”.</Text>
        ) : (
          <ol className="msgs-inner">
            <AnimatePresence initial={false}>
              {x.messages.map((m, i) => (
                // data-from reuses the Brain thread's bubbles: left is the other person, right is Jordi.
                <motion.li key={m.id} layout="position" className="msg mk-msg" data-from={m.from === "me" ? "jordi" : "claude"} {...arrive} transition={reduce ? { duration: 0 } : arrive.transition}>
                  {editing === m.id ? (
                    <textarea
                      autoFocus
                      className="mk-edit"
                      defaultValue={m.text}
                      aria-label="Edit message"
                      onKeyDown={(e) => {
                        if (e.key === "Escape") (e.currentTarget.value = m.text), e.currentTarget.blur();
                        if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) e.currentTarget.blur();
                      }}
                      onBlur={(e) => {
                        const text = e.target.value.trim();
                        if (text && text !== m.text) set(x.messages.map((y) => (y.id === m.id ? { ...y, text } : y)));
                        setEditing(null);
                      }}
                    />
                  ) : (
                    <p className="bubble">{m.text}</p>
                  )}
                  <HStack className="mk-acts" gap={0.5} vAlign="center">
                    {m.from === "me" && <CopyBtn text={m.text} />}
                    <IconButton className="mk-more" size="sm" variant="ghost" label="Edit message" tooltip="Edit" icon={<PencilSimple />} onClick={() => setEditing(m.id)} />
                    <IconButton className="mk-more" size="sm" variant="ghost" label="More for this message" tooltip="Move, switch side, delete" icon={<DotsThree />} onClick={(e) => menu(e, m, i)} />
                  </HStack>
                </motion.li>
              ))}
            </AnimatePresence>
          </ol>
        )}
      </section>
      <form className="msgs-composer" onSubmit={(e) => (e.preventDefault(), send())}>
        <VStack className="msgs-composer-inner" gap={2}>
          <Segmented label="Who says this" size="sm" value={side} onChange={setSide} options={[{ value: "me", label: "I say" }, { value: "them", label: "Parent says" }]} />
          <HStack className="msgs-field" vAlign="end">
            <textarea
              rows={1}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) (e.preventDefault(), send());
              }}
              placeholder={side === "me" ? "Write your message" : "What does the parent ask?"}
              aria-label={side === "me" ? "Your message" : "The parent's message"}
            />
            {draft.trim() && (
              <motion.button type="submit" className="msgs-send" aria-label="Add" data-sound="none" initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} whileTap={{ scale: 0.88 }} transition={{ type: "spring", stiffness: 500, damping: 26 }}>
                <ArrowUp size={16} weight="bold" />
              </motion.button>
            )}
          </HStack>
        </VStack>
      </form>
    </>
  );
}

function Plan({ x }: { x: Script }) {
  const live = useLive();
  const drop = useDropdown();
  const folder = live.folders.find((f) => f.id === x.folderId);
  const files = folder ? live.files.filter((f) => f.folderId === folder.id) : [];
  const set = (steps: PlanStep[]) => A.updateScript(x.id, { steps });
  const edit = (id: string, patch: Partial<PlanStep>) => set(x.steps.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  const add = () => set([...x.steps, { id: uid(), title: `Day ${x.steps.length + 1}`, text: "" }]);
  const stepMenu = (e: MouseEvent, p: PlanStep, i: number) => {
    const before = x.steps;
    drop(e, [
      { label: "Move up", onClick: () => set(shift(before, i, -1)) },
      { label: "Move down", onClick: () => set(shift(before, i, 1)) },
      { sep: true, label: "" },
      { label: "Delete", danger: true, onClick: () => (set(before.filter((y) => y.id !== p.id)), toast("Step deleted", { undo: () => set(before) })) },
    ]);
  };
  const folderMenu = (e: MouseEvent) =>
    drop(e, [
      ...live.folders.map((f) => ({ label: f.name, icon: <IconByName name={f.icon ?? "Folder"} size={16} />, onClick: () => A.updateScript(x.id, { folderId: f.id }) })),
      ...(folder ? [{ sep: true, label: "" }, { label: "Unlink folder", onClick: () => A.updateScript(x.id, { folderId: null }) }] : []),
    ]);

  return (
    <section className="mk-plan">
      <VStack className="mk-plan-inner" gap={4}>
        <Card variant="muted" padding={4} aria-label="Library folder">
          <VStack gap={2}>
            <HStack gap={2} vAlign="center" wrap="wrap">
              <Icon icon={Folder} size="sm" color="secondary" />
              <StackItem size="fill">
                <Heading level={3} maxLines={1}>{folder?.name ?? "No Library folder yet"}</Heading>
              </StackItem>
              {live.folders.length > 0 && <Button size="sm" variant="secondary" label={folder ? "Change" : "Link folder"} onClick={folderMenu} />}
              <Button size="sm" variant="ghost" label="Open Library" href={folder ? `/library?folder=${folder.id}` : "/library"} as={NextLink} />
            </HStack>
            {folder && !files.length && <Text type="supporting">Empty folder. Upload the class materials from the Library.</Text>}
            {files.map((f) => (
              <HStack key={f.id} gap={2} vAlign="center">
                <Icon icon={FileText} size="xsm" color="secondary" />
                <Link href={`/api/resources/files/${f.id}/content`} target="_blank" rel="noreferrer">{f.title}</Link>
              </HStack>
            ))}
          </VStack>
        </Card>

        <ol className="mk-steps">
          {x.steps.map((p, i) => (
            <li key={p.id} className="mk-step">
              <HStack gap={2} vAlign="center">
                <Text className="mk-step-n" aria-hidden weight="semibold">{String(i + 1)}</Text>
                <StackItem size="fill"><input className="input-bare headline" value={p.title} placeholder="Step title" aria-label="Step title" onChange={(e) => edit(p.id, { title: e.target.value })} /></StackItem>
                <CopyBtn text={[p.title, p.text].filter(Boolean).join("\n")} what={p.title || "step"} />
                <IconButton size="sm" variant="ghost" label={`More for ${p.title || "this step"}`} icon={<DotsThree />} onClick={(e) => stepMenu(e, p, i)} />
              </HStack>
              <TextArea label={`${p.title || "Step"} details`} isLabelHidden rows={3} width="100%" value={p.text} placeholder="What happens, what to prepare, what to send" onChange={(v) => edit(p.id, { text: v })} />
            </li>
          ))}
        </ol>
        <HStack>
          <Button icon={<Plus />} label="Add a day" onClick={add} />
        </HStack>
      </VStack>
    </section>
  );
}
