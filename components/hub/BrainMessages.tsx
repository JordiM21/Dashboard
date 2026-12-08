"use client";

/**
 * The written conversation with Claude, top of the Brain page. Claude's scheduled runs leave questions
 * here (through brain:do); Jordi's answers land in Firestore, the watcher mirrors them into the Brain's
 * MESSAGES.md, and Claude files them on its next run. Model and rules: lib/hub/brainMessages.ts.
 */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { collection, doc, onSnapshot, setDoc, updateDoc } from "firebase/firestore";
import { ArrowUp, Brain, Check, X } from "@phosphor-icons/react";
import { db } from "@/lib/firebase/client";
import { useAuth } from "@/lib/firebase/AuthContext";
import { byTime, MESSAGES, unprocessed, waitingOnJordi, type BrainMessage } from "@/lib/hub/brainMessages";
import { sfx } from "@/lib/hub/sound";
import { formatDateDMY, nowIso, uid } from "@/lib/hub/util";
import { VStack, HStack, StackItem } from "@astryxdesign/core/Layout";
import { Heading, Text } from "@astryxdesign/core/Text";
import { Card } from "@astryxdesign/core/Card";
import { Button } from "@astryxdesign/core/Button";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Badge } from "@astryxdesign/core/Badge";
import { Skeleton } from "@astryxdesign/core/Skeleton";

export function useBrainMessages(): BrainMessage[] | null {
  const { user } = useAuth();
  const [ms, setMs] = useState<BrainMessage[] | null>(null);
  useEffect(() => {
    if (!user) return;
    return onSnapshot(
      collection(db, MESSAGES),
      (s) => setMs(s.docs.map((d) => ({ ...d.data(), id: d.id }) as BrainMessage).sort(byTime)),
      () => setMs([])
    );
  }, [user]);
  return ms;
}

/** Questions Claude is waiting on: the badge on the Brain nav item. */
export function useOpenQuestions(): number {
  const ms = useBrainMessages();
  return useMemo(() => (ms ? waitingOnJordi(ms).length : 0), [ms]);
}

const time = (iso: string) => iso.slice(11, 16);
const dayLabel = (iso: string) => `${new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short" })} ${formatDateDMY(iso.slice(0, 10))}`;
const arrive = { initial: { opacity: 0, y: 18, scale: 0.86 }, animate: { opacity: 1, y: 0, scale: 1 }, transition: { type: "spring", stiffness: 420, damping: 28 } } as const;

export default function BrainMessages() {
  const ms = useBrainMessages();
  const reduce = useReducedMotion();
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const [to, setTo] = useState<string | null | "next">("next"); // a question's id, a free message (null), or the oldest open question
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const scroller = useRef<HTMLElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);

  const all = useMemo(() => ms ?? [], [ms]);
  // Claude's new messages come in one at a time behind a typing indicator, as they do on a phone.
  const incoming = all.find((m) => m.from === "claude" && !m.seenAt && !revealed.has(m.id));
  const shown = useMemo(() => all.filter((m) => m.from !== "claude" || m.seenAt || revealed.has(m.id)), [all, revealed]);
  const open = useMemo(() => waitingOnJordi(all), [all]);
  const answers = useMemo(() => new Map(all.filter((m) => m.replyTo).map((m) => [m.replyTo!, m])), [all]);
  const byId = useMemo(() => new Map(all.map((m) => [m.id, m])), [all]);
  const openShown = open.filter((m) => shown.includes(m));
  const target = to === "next" ? openShown[0] : to ? open.find((m) => m.id === to) : undefined;
  const awaiting = unprocessed(all).length;

  useEffect(() => {
    const id = incoming?.id;
    if (!id) return;
    const t = setTimeout(() => {
      setRevealed((r) => new Set(r).add(id));
      sfx.open();
      updateDoc(doc(db, MESSAGES, id), { seenAt: nowIso() }).catch(() => {});
    }, reduce ? 0 : 1000);
    return () => clearTimeout(t);
  }, [incoming?.id, reduce]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: reduce || !shown.length ? "auto" : "smooth" });
  }, [shown.length, !!incoming, reduce]); // eslint-disable-line react-hooks/exhaustive-deps

  async function send(text: string, question?: BrainMessage) {
    const clean = text.trim();
    if (!clean) return;
    setError("");
    setDraft("");
    setTo("next");
    sfx.primary();
    const m: Omit<BrainMessage, "id"> = {
      from: "jordi", text: clean, at: nowIso(),
      ...(question ? { replyTo: question.id } : {}),
      ...(question?.about ? { about: question.about } : {}),
      ...(question?.student ? { student: question.student } : {}),
    };
    try {
      await setDoc(doc(db, MESSAGES, uid()), m);
    } catch {
      setDraft(clean);
      setTo(question?.id ?? null); // the retry must answer the same question
      setError("Your message didn't send. It's back in the box.");
    }
  }

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send(draft, target);
    }
  };

  return (
    <Card padding={0} className="msgs" aria-label="Messages with Claude">
      <HStack as="header" className="msgs-head" gap={3} vAlign="center">
        <HStack className="msgs-avatar"><Brain size={20} weight="duotone" /></HStack>
        <StackItem size="fill">
          <VStack gap={0}>
            <Heading level={2}>Claude</Heading>
            <Text type="supporting">{awaiting ? `Will read ${awaiting === 1 ? "your message" : `your ${awaiting} messages`} on the next scheduled run` : "Asks and reads replies on every scheduled run"}</Text>
          </VStack>
        </StackItem>
        {open.length > 0 && <Badge variant="warning" label={`${open.length} to answer`} />}
      </HStack>

      <section className="msgs-scroll" ref={scroller} role="log" aria-live="polite" aria-label="Conversation">
        {!ms ? (
          <Skeleton height={120} />
        ) : !all.length ? (
          <Text className="msgs-empty" color="secondary">Claude’s questions about your priorities land here after each scheduled run. Answer once and it stays on record.</Text>
        ) : (
          <ol className="msgs-inner">
            <AnimatePresence initial={false}>
              {shown.map((m, i) => {
                const prev = shown[i - 1];
                const newDay = !prev || prev.at.slice(0, 10) !== m.at.slice(0, 10);
                const quote = m.replyTo && prev?.id !== m.replyTo ? byId.get(m.replyTo) : null;
                return (
                  <motion.li key={m.id} layout="position" className="msg-row">
                    {newDay && <Text className="msgs-day" type="supporting" size="xsm">{dayLabel(m.at)}</Text>}
                    <motion.div className="msg" data-from={m.from} {...arrive} transition={reduce ? { duration: 0 } : arrive.transition}>
                      {m.from === "claude" && m.ask ? (
                        <QuestionCard
                          m={m}
                          answered={answers.has(m.id)}
                          active={target?.id === m.id}
                          onOption={(o) => send(o, m)}
                          onReply={() => (setTo(m.id), input.current?.focus())}
                        />
                      ) : (
                        <>
                          {quote && <Text className="msg-quote" type="supporting" maxLines={1}>{`↪ ${quote.text}`}</Text>}
                          <p className="bubble">{m.text}</p>
                          <Receipt m={m} isLast={i === shown.length - 1} />
                        </>
                      )}
                    </motion.div>
                  </motion.li>
                );
              })}
              {incoming && (
                <motion.li key="typing" className="msg" data-from="claude" {...arrive} exit={{ opacity: 0, scale: 0.9 }} aria-label="Claude is writing">
                  <p className="msg-typing"><i /><i /><i /></p>
                </motion.li>
              )}
            </AnimatePresence>
          </ol>
        )}
      </section>

      <form className="msgs-composer" onSubmit={(e) => (e.preventDefault(), send(draft, target))}>
        <VStack className="msgs-composer-inner" gap={2}>
          <AnimatePresence initial={false} mode="popLayout">
            {target && (
              <motion.div key={target.id} className="msgs-replying" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.18 }}>
                <Text size="sm" maxLines={1}>
                  <b>{`Replying${openShown.length > 1 ? ` · ${openShown.indexOf(target) + 1} of ${openShown.length}` : ""}`}</b>{` · ${target.about ?? target.text}`}
                </Text>
                <IconButton size="sm" variant="ghost" label="Send as a new message instead" tooltip="Send as a new message instead" icon={<X />} onClick={() => setTo(null)} />
              </motion.div>
            )}
          </AnimatePresence>
          {error && <Text size="sm" color="inherit" role="alert" style={{ color: "var(--color-text-error)" }}>{error}</Text>}
          <HStack className="msgs-field" vAlign="end">
            <textarea ref={input} rows={1} value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={onKey} placeholder={target ? "Write your answer" : "Tell Claude something it should know"} aria-label="Message to Claude" />
            {draft.trim() && (
              <motion.button type="submit" className="msgs-send" aria-label="Send" data-sound="none" initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} whileTap={{ scale: 0.88 }} transition={{ type: "spring", stiffness: 500, damping: 26 }}>
                <ArrowUp size={16} weight="bold" />
              </motion.button>
            )}
          </HStack>
        </VStack>
      </form>
    </Card>
  );
}

function QuestionCard({ m, answered, active, onOption, onReply }: { m: BrainMessage; answered: boolean; active: boolean; onOption: (o: string) => void; onReply: () => void }) {
  const state = m.closedAt ? "closed" : answered ? "done" : "open";
  return (
    <VStack className="msg-card" gap={2} data-target={active} data-state={state}>
      <HStack gap={2} vAlign="center">
        <StackItem size="fill">
          <Text type="label" color="accent">{m.about ?? "Question"}</Text>
        </StackItem>
        <Text type="supporting" size="xsm">{`${m.source ? `${m.source} · ` : ""}${time(m.at)}`}</Text>
      </HStack>
      <Text>{m.text}</Text>
      {state === "open" && (
        <HStack gap={1.5} wrap="wrap">
          {m.options?.map((o) => (
            <Button key={o} size="sm" variant="secondary" label={o} data-sound="none" onClick={() => onOption(o)} />
          ))}
          <Button size="sm" variant={m.options?.length ? "ghost" : "secondary"} label={m.options?.length ? "Something else" : "Reply"} onClick={onReply} />
        </HStack>
      )}
      {state === "closed" && <Text type="supporting" size="xsm">No longer needed</Text>}
    </VStack>
  );
}

/** Under each of Jordi's messages: was it read, and what did Claude keep from it. */
function Receipt({ m, isLast }: { m: BrainMessage; isLast: boolean }) {
  if (m.from === "claude") return <Text className="msg-meta" type="supporting" size="xsm">{`${m.source ? `${m.source} · ` : ""}${time(m.at)}`}</Text>;
  return (
    <>
      {m.readAt ? (
        <Text className="msg-meta" type="supporting" size="xsm">{`Read by Claude · ${formatDateDMY(m.readAt.slice(0, 10))} ${time(m.readAt)}`}</Text>
      ) : (
        isLast && <Text className="msg-meta" type="supporting" size="xsm">{`Delivered · ${time(m.at)}`}</Text>
      )}
      {m.learned && (
        <motion.span className="msg-learned" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
          <Check size={13} weight="bold" style={{ flex: "none", marginTop: 2 }} />
          <Text size="sm">{`Saved: ${m.learned}`}</Text>
        </motion.span>
      )}
    </>
  );
}
