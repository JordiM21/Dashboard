"use client";

/** Inspector (§3): any record opens here, over the Dock, never over the canvas. Edits save as you type. */
import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { X, Archive, Plus, Trash, ArrowSquareOut, PushPin, CheckCircle, ArrowCounterClockwise, Eye, PencilSimple } from "@phosphor-icons/react";
import { useHub } from "@/lib/hub/store";
import { useLive } from "@/lib/hub/live";
import * as A from "@/lib/hub/actions";
import { lifecycle, price, tenureMonths, goalProgress } from "@/lib/hub/metrics";
import { studentPaymentStatus, PAYMENT_STATUS_LABEL } from "@/lib/studentStatus";
import { formatDateDMY, money, nowIso, relDay, uid, today, hhmm } from "@/lib/hub/util";
import type { Collection, FieldDef, Goal, Item, Note, Task, TaskStatus } from "@/lib/hub/types";
import { Select, Avatar, Check, Progress, Segmented, DateField, spring, useSheetDrag } from "./ui";
import { CoverPicker, IconPicker, TagInput, useAllTags } from "./Customize";
import type { Rec } from "./Shell";
import StudentSheet from "./StudentSheet";
import { StudentLink } from "./screens/Finance";
import { VStack, HStack, StackItem } from "@astryxdesign/core/Layout";
import { Heading, Text } from "@astryxdesign/core/Text";
import { Card } from "@astryxdesign/core/Card";
import { Button } from "@astryxdesign/core/Button";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Badge } from "@astryxdesign/core/Badge";
import { Icon } from "@astryxdesign/core/Icon";
import { TextInput } from "@astryxdesign/core/TextInput";
import { TextArea } from "@astryxdesign/core/TextArea";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { ToggleButton } from "@astryxdesign/core/ToggleButton";
import { Token } from "@astryxdesign/core/Token";
import { MetadataList, MetadataListItem } from "@astryxdesign/core/MetadataList";

/** Desktop: slides in over the Dock. Phone: a full-height bottom sheet you can pull down to close. */
export default function Inspector({ rec, onClose, mobile }: { rec: Rec; onClose: () => void; mobile?: boolean }) {
  const drag = useSheetDrag(onClose);
  const panels = (
    <>
      {rec.kind === "task" && <TaskPanel id={rec.id} onClose={onClose} />}
      {rec.kind === "student" && <StudentPanel id={rec.id} onClose={onClose} />}
      {rec.kind === "note" && <NotePanel id={rec.id} onClose={onClose} />}
      {rec.kind === "item" && <ItemPanel id={rec.id} onClose={onClose} />}
      {rec.kind === "goal" && <GoalPanel id={rec.id} onClose={onClose} />}
      {rec.kind === "tx" && <TxPanel id={rec.id} onClose={onClose} />}
    </>
  );
  if (mobile)
    return (
      <>
        <motion.div className="scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
        <motion.div className="inspector inspector-sheet" role="dialog" aria-label="Inspector" initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%", transition: { duration: 0.24, ease: [0.4, 0, 1, 1] } }} transition={spring.panel} {...drag}>
          <span className="sheet-grab" aria-hidden />
          {panels}
        </motion.div>
      </>
    );
  return (
    <motion.div className="inspector" role="dialog" aria-label="Inspector" initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%", transition: { duration: 0.22, ease: [0.4, 0, 1, 1] } }} transition={spring.panel}>
      {panels}
    </motion.div>
  );
}

function Head({ kind, onClose, children }: { kind: string; onClose: () => void; children?: ReactNode }) {
  return (
    <HStack className="insp-head" gap={1} vAlign="center">
      <Text type="label" color="secondary">{kind}</Text>
      <StackItem size="fill">{null}</StackItem>
      {children}
      <IconButton label="Close inspector (Esc)" tooltip="Close (Esc)" variant="ghost" icon={<X />} onClick={onClose} />
    </HStack>
  );
}

function Body({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return (
    <VStack className="insp-body" gap={5} style={style}>
      {children}
    </VStack>
  );
}

/** A labelled property row; Props stacks them. */
function Prop({ label, children }: { label: string; children: ReactNode }) {
  return (
    <HStack gap={3} vAlign="center">
      <StackItem style={{ width: 104, flex: "none" }}>
        <Text type="supporting">{label}</Text>
      </StackItem>
      <StackItem size="fill">{children}</StackItem>
    </HStack>
  );
}
const Props = ({ children }: { children: ReactNode }) => <VStack gap={2}>{children}</VStack>;

function Section({ title, end, children }: { title: string; end?: ReactNode; children: ReactNode }) {
  return (
    <VStack as="section" gap={1.5}>
      <HStack gap={2} vAlign="center">
        <Text type="label" color="secondary">{title}</Text>
        <StackItem size="fill">{null}</StackItem>
        {end}
      </HStack>
      {children}
    </VStack>
  );
}

const Gone = ({ onClose }: { onClose: () => void }) => (
  <>
    <Head kind="Record" onClose={onClose} />
    <Body>
      <Text color="secondary">This record no longer exists.</Text>
    </Body>
  </>
);

const Txt = ({ label, value, onChange, placeholder }: { label: string; value?: string | null; onChange: (v: string) => void; placeholder?: string }) => <TextInput label={label} isLabelHidden size="sm" width="100%" value={value ?? ""} onChange={onChange} placeholder={placeholder} />;
const Num = ({ label, value, onChange, units, width }: { label: string; value?: number | null; onChange: (v: number | null) => void; units?: string; width?: number }) => (
  <NumberInput label={label} isLabelHidden size="sm" width={width ?? "100%"} units={units} value={value ?? null} onChange={(v) => onChange(Number.isFinite(v) ? v : null)} />
);

/* ---------------------------------------------------------------- task */

const STATUSES: { value: TaskStatus; label: string }[] = [
  { value: "inbox", label: "Inbox" },
  { value: "next", label: "Next" },
  { value: "doing", label: "Doing" },
  { value: "waiting", label: "Waiting" },
  { value: "done", label: "Done" },
];

function TaskPanel({ id, onClose }: { id: string; onClose: () => void }) {
  const s = useHub();
  const live = useLive();
  const t = s.tasks.find((x) => x.id === id);
  const [newItem, setNewItem] = useState("");
  if (!t) return <Gone onClose={onClose} />;
  const up = (patch: Partial<Task>) => A.updateTask(t.id, patch);
  const area = s.areas.find((a) => a.id === t.areaId);

  return (
    <>
      <Head kind="Task" onClose={onClose}>
        <IconButton label="Archive task" tooltip="Archive" variant="ghost" icon={<Archive />} onClick={() => (A.archive("tasks", t.id, "Task archived"), onClose())} />
      </Head>
      <Body style={{ borderTop: `4px solid ${area?.color ?? "transparent"}` }}>
        <HStack gap={3} vAlign="start">
          <Check checked={t.status === "done"} priority={t.priority} label="Complete" onChange={(e) => (t.status === "done" ? A.reopenTask(t.id) : A.completeTask(t.id, { x: e.clientX, y: e.clientY }))} />
          <StackItem size="fill">
            <textarea className="input-bare title" rows={2} value={t.title} onChange={(e) => up({ title: e.target.value })} aria-label="Title" />
          </StackItem>
        </HStack>
        <Segmented label="Status" size="sm" value={t.status === "dropped" ? "next" : t.status} onChange={(v) => (v === "done" ? A.completeTask(t.id) : up({ status: v, completedAt: null }))} options={STATUSES} />
        {t.status === "waiting" && (
          <Card variant="yellow" padding={3}>
            <Props>
              <Prop label="Waiting on">
                <Txt label="Waiting on" value={t.waitingOn} onChange={(v) => up({ waitingOn: v })} placeholder="Parent reply, template approval…" />
              </Prop>
              <Prop label="Follow up">
                <DateField label="Follow up" value={t.followUp} onChange={(v) => up({ followUp: v })} />
              </Prop>
            </Props>
          </Card>
        )}
        <Props>
          <Prop label="Area">
            <Select aria-label="Area" value={t.areaId} onChange={(e) => up({ areaId: e.target.value })}>
              {s.areas.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </Select>
          </Prop>
          <Prop label="Project">
            <Select aria-label="Project" value={t.projectId ?? ""} onChange={(e) => up({ projectId: e.target.value || null })}>
              <option value="">None</option>
              {s.projects.filter((p) => !p.archivedAt).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </Select>
          </Prop>
          <Prop label="Priority">
            <Segmented label="Priority" size="sm" value={String(t.priority)} onChange={(v) => up({ priority: Number(v) as 1 | 2 | 3 })} options={[{ value: "1", label: "P1" }, { value: "2", label: "P2" }, { value: "3", label: "P3" }]} />
          </Prop>
          <Prop label="Scheduled">
            <DateField label="Scheduled" value={t.scheduled} onChange={(v) => up({ scheduled: v })} />
          </Prop>
          <Prop label="Due">
            <DateField label="Due" value={t.due} onChange={(v) => up({ due: v })} />
          </Prop>
          <Prop label="Estimate">
            <Num label="Estimate" units="min" width={130} value={t.estimate} onChange={(v) => up({ estimate: v })} />
          </Prop>
          <Prop label="Repeats">
            <Select
              aria-label="Repeats"
              value={t.recurrence ? (t.recurrence.kind === "after" ? `after:${t.recurrence.n}` : t.recurrence.kind) : ""}
              onChange={(e) => {
                const v = e.target.value;
                up({ recurrence: !v ? null : v.startsWith("after") ? { kind: "after", n: Number(v.split(":")[1]) } : v === "weekly" ? { kind: "weekly", days: [new Date().getDay()] } : { kind: v as "daily" | "monthly" } });
              }}
            >
              <option value="">Never</option>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
              <option value="after:3">3 days after completion</option>
              <option value="after:7">7 days after completion</option>
            </Select>
          </Prop>
          {t.recurrence?.kind === "weekly" && (
            <Prop label="On">
              <HStack gap={1} wrap="wrap">
                {"SMTWTFS".split("").map((d, i) => {
                  const on = !!t.recurrence?.days?.includes(i);
                  return <ToggleButton key={i} size="sm" label={d} isPressed={on} onPressedChange={() => up({ recurrence: { kind: "weekly", days: on ? t.recurrence!.days!.filter((x) => x !== i) : [...(t.recurrence!.days ?? []), i] } })} />;
                })}
              </HStack>
            </Prop>
          )}
          <Prop label="Student">
            <Select aria-label="Student" value={t.studentId ?? ""} onChange={(e) => up({ studentId: e.target.value || null })}>
              <option value="">None</option>
              {live.students.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </Select>
          </Prop>
          <Prop label="Group">
            <Select aria-label="Group" value={t.groupId ?? ""} onChange={(e) => up({ groupId: e.target.value || null })}>
              <option value="">None</option>
              {live.groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </Select>
          </Prop>
        </Props>

        <Section title="Checklist" end={t.checklist.length > 0 && <Text type="supporting" hasTabularNumbers>{`${t.checklist.filter((c) => c.done).length}/${t.checklist.length}`}</Text>}>
          {t.checklist.map((c) => (
            <HStack key={c.id} gap={2} vAlign="center">
              <Check square checked={c.done} label={c.title} onChange={() => up({ checklist: t.checklist.map((x) => (x.id === c.id ? { ...x, done: !x.done } : x)) })} />
              <StackItem size="fill">
                <input className="input-bare" data-done={c.done} value={c.title} onChange={(e) => up({ checklist: t.checklist.map((x) => (x.id === c.id ? { ...x, title: e.target.value } : x)) })} />
              </StackItem>
              <IconButton label="Remove item" size="sm" variant="ghost" icon={<X />} onClick={() => up({ checklist: t.checklist.filter((x) => x.id !== c.id) })} />
            </HStack>
          ))}
          <HStack
            as="form"
            gap={2}
            vAlign="center"
            onSubmit={(e) => {
              e.preventDefault();
              if (!newItem.trim()) return;
              up({ checklist: [...t.checklist, { id: uid(), title: newItem.trim(), done: false }] });
              setNewItem("");
            }}
          >
            <Icon icon={Plus} size="sm" color="secondary" />
            <StackItem size="fill">
              <input className="input-bare callout" placeholder="Add a step" value={newItem} onChange={(e) => setNewItem(e.target.value)} />
            </StackItem>
          </HStack>
        </Section>

        <TextArea label="Notes" rows={4} width="100%" value={t.notes} onChange={(v) => up({ notes: v })} placeholder="Context, links, what done looks like…" />

        {t.log.length > 0 && (
          <Section title="Activity">
            {[...t.log].reverse().slice(0, 8).map((l, i) => (
              <HStack key={i} gap={2} vAlign="center">
                <StackItem style={{ width: 120, flex: "none" }}>
                  <Text type="supporting" size="xsm" hasTabularNumbers>{`${formatDateDMY(l.at)} ${hhmm(new Date(l.at))}`}</Text>
                </StackItem>
                <Text type="supporting">{l.text}</Text>
              </HStack>
            ))}
            <Text type="supporting" size="xsm">{`Created ${formatDateDMY(t.createdAt)}`}</Text>
          </Section>
        )}
      </Body>
    </>
  );
}

/* ---------------------------------------------------------------- student */

function StudentPanel({ id, onClose }: { id: string; onClose: () => void }) {
  const live = useLive();
  const st = live.students.find((x) => x.id === id);
  if (!st) return <Gone onClose={onClose} />;
  return (
    <>
      <Head kind="Student" onClose={onClose}>
        <Button size="sm" icon={<Plus />} label="Follow-up task" onClick={() => A.addTask({ title: `Follow up with ${st.name}'s parent`, areaId: "let", priority: 1, due: today(), studentId: id })} />
      </Head>
      <Body>
        <StudentBody id={id} />
      </Body>
    </>
  );
}

/** Student detail — used by the Inspector and by Academy's list + detail. */
export function StudentBody({ id }: { id: string }) {
  const s = useHub();
  const live = useLive();
  const [editing, setEditing] = useState(false);
  const st = live.students.find((x) => x.id === id);
  if (!st) return null;
  const meta = s.studentMeta[id];
  const lc = lifecycle(st, meta);
  const status = studentPaymentStatus(st.nextPayment);
  const group = live.groups.find((g) => g.name.trim().toLowerCase() === (st.classGroup ?? "").trim().toLowerCase());
  const logs = s.lessons.filter((l) => l.groupId === group?.id && l.attendance[id] !== undefined);
  const att = logs.length ? Math.round((logs.filter((l) => l.attendance[id]).length / logs.length) * 100) : null;
  const payments = live.transactions.filter((t) => t.studentId === id || (st.parentEmail && t.payerEmail === st.parentEmail)).slice(0, 8);
  const tasks = s.tasks.filter((t) => t.studentId === id && !t.archivedAt);
  const notes = s.notes.filter((n) => n.studentId === id && !n.archivedAt);
  const tone = status === "late" ? "error" : status === "pending" ? "warning" : status === "up_to_date" ? "success" : "neutral";

  return (
    <>
      <HStack gap={3} vAlign="center">
        <Avatar name={st.name} src={st.photoUrl} size="lg" />
        <StackItem size="fill">
          <VStack gap={1}>
            <Heading level={2}>{st.name}</Heading>
            <HStack gap={1}>
              <Badge variant={tone} label={PAYMENT_STATUS_LABEL[status]} />
              {group && <Badge label={group.name} />}
            </HStack>
          </VStack>
        </StackItem>
        <Button size="sm" variant="secondary" icon={<PencilSimple />} label="Edit" onClick={() => setEditing(true)} />
      </HStack>
      <StudentSheet open={editing} onClose={() => setEditing(false)} student={st} />
      <Props>
        <Prop label="Lifecycle">
          <Select aria-label="Lifecycle" value={lc} onChange={(e) => A.setStudentMeta(id, { lifecycle: e.target.value as any, churnedAt: ["churned", "alumni"].includes(e.target.value) ? today() : null })}>
            {["lead", "trial", "active", "paused", "alumni", "churned"].map((x) => (
              <option key={x} value={x}>
                {x[0].toUpperCase() + x.slice(1)}
              </option>
            ))}
          </Select>
        </Prop>
        <Prop label="Price paid">
          <HStack gap={2} vAlign="center">
            <Text>{`$${price(st)}/mo`}</Text>
            {price(st) < 50 && <Badge variant="purple" label="Discount" />}
          </HStack>
        </Prop>
        <Prop label="Next payment">
          <Text hasTabularNumbers>{formatDateDMY(st.nextPayment)}</Text>
        </Prop>
        <Prop label="Tenure">
          <Text>{`${tenureMonths(st, meta)} months`}</Text>
        </Prop>
        <Prop label="Start date">
          <DateField label="Start date" value={meta?.startDate ?? (st.createdAt ?? "").slice(0, 10)} onChange={(v) => v && A.setStudentMeta(id, { startDate: v })} />
        </Prop>
        <Prop label="Attendance">
          <Text>{att == null ? "No logs yet" : `${att}% · ${logs.length} lessons`}</Text>
        </Prop>
        <Prop label="Parent">
          <Text maxLines={1}>{st.parentEmail ?? "—"}</Text>
        </Prop>
      </Props>
      {lc === "alumni" && <TextInput label="Returning-student offer" size="sm" width="100%" value={meta?.returningOffer ?? ""} onChange={(v) => A.setStudentMeta(id, { returningOffer: v })} placeholder="e.g. First month $40, sent 02-10" />}
      <Section title="Payments">
        {payments.length === 0 && <Text type="supporting">No payments linked yet.</Text>}
        {payments.map((p) => (
          <HStack key={p.id} gap={2} vAlign="center">
            <StackItem style={{ width: 86, flex: "none" }}>
              <Text type="supporting" hasTabularNumbers>{formatDateDMY(p.date)}</Text>
            </StackItem>
            <StackItem size="fill">
              <Text maxLines={1}>{p.description}</Text>
            </StackItem>
            <Text weight="semibold" hasTabularNumbers>{`$${money(p.amount, 2)}`}</Text>
          </HStack>
        ))}
      </Section>
      <Section title="Tasks">
        {tasks.length === 0 && <Text type="supporting">No linked tasks.</Text>}
        {tasks.map((t) => (
          <MiniTask key={t.id} t={t} />
        ))}
      </Section>
      <Section title="Notes timeline" end={<Button size="sm" variant="ghost" icon={<Plus />} label="Note" onClick={() => A.addNote({ title: `Note · ${st.name}`, studentId: id, areaId: "let", type: "meeting" })} />}>
        {st.notes && (
          <Card variant="muted" padding={3}>
            <Text>{st.notes}</Text>
          </Card>
        )}
        {notes.map((n) => (
          <Card key={n.id} variant="muted" padding={3}>
            <VStack gap={1}>
              <HStack gap={2} vAlign="center">
                <Text weight="semibold">{n.title}</Text>
                <StackItem size="fill">{null}</StackItem>
                <Text type="supporting" size="xsm">{formatDateDMY(n.createdAt)}</Text>
              </HStack>
              <textarea className="input-bare callout" rows={2} value={n.body} onChange={(e) => A.updateNote(n.id, { body: e.target.value })} placeholder="Write…" />
            </VStack>
          </Card>
        ))}
      </Section>
    </>
  );
}

function MiniTask({ t }: { t: Task }) {
  const done = t.status === "done";
  return (
    <HStack gap={2} vAlign="center">
      <Check checked={done} priority={t.priority} label={t.title} onChange={(e) => (done ? A.reopenTask(t.id) : A.completeTask(t.id, { x: e.clientX, y: e.clientY }))} />
      <StackItem size="fill">
        <Text maxLines={1} hasStrikethrough={done} color={done ? "secondary" : "primary"}>{t.title}</Text>
      </StackItem>
      <Text type="supporting" size="xsm">{relDay(t.due ?? t.scheduled)}</Text>
    </HStack>
  );
}

/* ---------------------------------------------------------------- note */

function NotePanel({ id, onClose }: { id: string; onClose: () => void }) {
  const s = useHub();
  const n = s.notes.find((x) => x.id === id);
  const [edit, setEdit] = useState(() => !n?.body);
  const tags = useAllTags();
  if (!n) return <Gone onClose={onClose} />;
  const up = (p: Partial<Note>) => A.updateNote(n.id, p);
  return (
    <>
      <Head kind="Note" onClose={onClose}>
        <ToggleButton label={n.pinned ? "Unpin" : "Pin to top"} icon={<PushPin weight={n.pinned ? "fill" : "regular"} />} isPressed={n.pinned} onPressedChange={() => up({ pinned: !n.pinned })} />
        <IconButton label={edit ? "Preview" : "Edit"} tooltip={edit ? "Preview" : "Edit"} variant="ghost" icon={edit ? <Eye /> : <PencilSimple />} onClick={() => setEdit(!edit)} />
        <IconButton label="Archive note" tooltip="Archive" variant="ghost" icon={<Archive />} onClick={() => (A.archive("notes", n.id, "Note archived"), onClose())} />
      </Head>
      <Body>
        {n.cover && <CoverPicker value={n.cover} onChange={(cover) => up({ cover })} height={120} />}
        <HStack gap={2} vAlign="center">
          <IconPicker icon={n.icon ?? "Note"} color={s.areas.find((a) => a.id === n.areaId)?.color} size={36} onIcon={(icon) => up({ icon })} />
          <StackItem size="fill">
            <input className="input-bare title" value={n.title} onChange={(e) => up({ title: e.target.value })} aria-label="Title" />
          </StackItem>
          {!n.cover && <CoverPicker value={undefined} compact onChange={(cover) => up({ cover })} />}
        </HStack>
        <Props>
          <Prop label="Type">
            <Segmented label="Type" size="sm" value={n.type} onChange={(v) => up({ type: v })} options={[{ value: "doc", label: "Doc" }, { value: "plan", label: "Plan" }, { value: "meeting", label: "Meeting" }, { value: "reference", label: "Ref" }]} />
          </Prop>
          <Prop label="Area">
            <Select aria-label="Area" value={n.areaId} onChange={(e) => up({ areaId: e.target.value })}>
              {s.areas.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </Select>
          </Prop>
          <Prop label="Project">
            <Select aria-label="Project" value={n.projectId ?? ""} onChange={(e) => up({ projectId: e.target.value || null })}>
              <option value="">None</option>
              {s.projects.filter((p) => !p.archivedAt).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </Select>
          </Prop>
          <Prop label="Link">
            <HStack gap={1} vAlign="center">
              <StackItem size="fill">
                <Txt label="Link" value={n.link} onChange={(v) => up({ link: v })} placeholder="obsidian://… or https://…" />
              </StackItem>
              {n.link && <IconButton label="Open link" size="sm" variant="ghost" icon={<ArrowSquareOut />} onClick={() => window.open(n.link!, n.link!.startsWith("obsidian:") ? "_self" : "_blank", "noreferrer")} />}
            </HStack>
          </Prop>
          <Prop label="Tags">
            <TagInput value={n.tags ?? []} onChange={(tags) => up({ tags })} suggest={tags} />
          </Prop>
        </Props>
        {edit ? (
          <textarea className="textarea note-src" value={n.body} onChange={(e) => up({ body: e.target.value })} placeholder="Markdown…" autoFocus />
        ) : (
          <section className="prose" onDoubleClick={() => setEdit(true)}>
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{n.body || "_Empty — double-click to write._"}</ReactMarkdown>
          </section>
        )}
      </Body>
    </>
  );
}

/* ---------------------------------------------------------------- item */

export function FieldInput({ f, value, onChange }: { f: FieldDef; value: unknown; onChange: (v: unknown) => void }) {
  switch (f.type) {
    case "number":
      return <Num label={f.label} value={value as number} onChange={onChange} />;
    case "date":
      return <DateField label={f.label} value={value as string} onChange={(v) => onChange(v ?? "")} />;
    case "checkbox":
      return <Check square checked={!!value} label={f.label} onChange={() => onChange(!value)} />;
    case "select":
      return (
        <Select aria-label={f.label} value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value)}>
          <option value="">—</option>
          {f.options?.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </Select>
      );
    case "multiselect": {
      const arr = (value as string[]) ?? [];
      return (
        <HStack gap={1} wrap="wrap">
          {f.options?.map((o) => (
            <Token key={o} size="sm" color={arr.includes(o) ? "purple" : "default"} label={o} onClick={() => onChange(arr.includes(o) ? arr.filter((x) => x !== o) : [...arr, o])} />
          ))}
        </HStack>
      );
    }
    default:
      return <Txt label={f.label} value={value as string} onChange={onChange} />;
  }
}

function ItemPanel({ id, onClose }: { id: string; onClose: () => void }) {
  const s = useHub();
  const it = s.items.find((x) => x.id === id);
  const c = s.collections.find((x) => x.id === it?.collectionId) as Collection | undefined;
  const tags = useAllTags();
  if (!it || !c) return <Gone onClose={onClose} />;
  const up = (p: Partial<Item>) => A.updateItem(it.id, p);
  return (
    <>
      <Head kind={c.name} onClose={onClose}>
        <IconButton label="Archive item" tooltip="Archive" variant="ghost" icon={<Archive />} onClick={() => (A.archive("items", it.id, "Item archived"), onClose())} />
      </Head>
      <Body>
        {it.image ? <CoverPicker value={it.image} onChange={(image) => up({ image })} height={200} /> : <CoverPicker value={undefined} onChange={(image) => up({ image })} />}
        <input className="input-bare title" value={it.title} onChange={(e) => up({ title: e.target.value })} aria-label="Title" />
        <TextArea label="Description" isLabelHidden rows={3} width="100%" value={it.description ?? ""} onChange={(v) => up({ description: v })} placeholder="Notes, thoughts, where you left off…" />
        {it.doneAt && (
          <HStack>
            <Badge variant="success" label={`Done · ${formatDateDMY(it.doneAt)}`} />
          </HStack>
        )}
        <Props>
          {c.fields.map((f) => (
            <Prop key={f.key} label={f.label}>
              <FieldInput f={f} value={it.values[f.key]} onChange={(v) => up({ values: { [f.key]: v } })} />
            </Prop>
          ))}
          <Prop label="Link">
            <Txt label="Link" value={it.link} onChange={(v) => up({ link: v })} placeholder="https://…" />
          </Prop>
          <Prop label="Tags">
            <TagInput value={it.tags ?? []} onChange={(tags) => up({ tags })} suggest={tags} />
          </Prop>
        </Props>
        {!c.doneField && (
          <HStack>
            <Button variant="secondary" icon={it.doneAt ? <ArrowCounterClockwise /> : <CheckCircle />} label={it.doneAt ? "Mark not done" : "Mark done"} onClick={() => up({ doneAt: it.doneAt ? null : nowIso() })} />
          </HStack>
        )}
      </Body>
    </>
  );
}

/* ---------------------------------------------------------------- goal */

function GoalPanel({ id, onClose }: { id: string; onClose: () => void }) {
  const router = useRouter();
  const s = useHub();
  const live = useLive();
  const g = s.goals.find((x) => x.id === id);
  const [val, setVal] = useState<number | null>(null);
  const prog = useMemo(() => (g ? goalProgress(g, s, live) : null), [g, s, live]);
  if (!g || !prog) return <Gone onClose={onClose} />;
  const up = (p: Partial<Goal>) => A.updateGoal(g.id, p);
  const someday = g.horizon === "someday";
  const fmt = (v: number) => (g.unit === "$" ? `$${money(v)}` : `${v} ${g.unit}`);
  return (
    <>
      <Head kind={someday ? "Plan" : "Goal"} onClose={onClose}>
        {someday && (
          <Button
            size="sm"
            label="Promote to project"
            onClick={() => {
              const p = A.addProject({ title: g.title, areaId: g.areaId, outcome: "", status: "planned" });
              A.updateGoal(g.id, { planStatus: "booked", projectId: p.id });
              router.push(`/tasks/p/${p.id}`);
            }}
          />
        )}
        <IconButton label="Archive" tooltip="Archive" variant="ghost" icon={<Trash />} onClick={() => (A.archive("goals", g.id, "Archived"), onClose())} />
      </Head>
      <Body>
        {g.cover && <CoverPicker value={g.cover} onChange={(cover) => up({ cover })} height={120} />}
        <HStack gap={2} vAlign="center">
          <IconPicker icon={g.icon ?? (someday ? "Folder" : "Target")} color={s.areas.find((a) => a.id === g.areaId)?.color} size={36} onIcon={(icon) => up({ icon })} />
          <StackItem size="fill">
            <input className="input-bare title" value={g.title} onChange={(e) => up({ title: e.target.value })} aria-label="Title" />
          </StackItem>
          {!g.cover && <CoverPicker value={undefined} compact onChange={(cover) => up({ cover })} />}
        </HStack>
        <textarea className="input-bare callout inline-edit" rows={2} value={g.description ?? ""} onChange={(e) => up({ description: e.target.value })} placeholder="Why this matters…" aria-label="Description" />
        {!someday && (
          <VStack gap={2}>
            <Progress value={prog.pct} label="Goal progress" />
            <HStack gap={2} vAlign="center">
              <Text weight="semibold" hasTabularNumbers>{`${g.unit === "$" ? `$${money(prog.value)}` : prog.value} / ${fmt(prog.target)}`}</Text>
              <StackItem size="fill">{null}</StackItem>
              <Text type="supporting">{prog.pace ?? (prog.defeated ? "Defeated" : "")}</Text>
            </HStack>
          </VStack>
        )}
        <Props>
          <Prop label="Area">
            <Select aria-label="Area" value={g.areaId} onChange={(e) => up({ areaId: e.target.value })}>
              {s.areas.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </Select>
          </Prop>
          <Prop label="Horizon">
            <Segmented label="Horizon" size="sm" value={g.horizon} onChange={(v) => up({ horizon: v })} options={[{ value: "week", label: "Week" }, { value: "quarter", label: "Quarter" }, { value: "year", label: "Year" }, { value: "someday", label: "Someday" }]} />
          </Prop>
          {someday ? (
            <>
              <Prop label="Timeframe">
                <Txt label="Timeframe" value={g.timeframe} onChange={(v) => up({ timeframe: v })} placeholder="Spring, next year…" />
              </Prop>
              <Prop label="Budget">
                <Num label="Budget" units="$" value={g.budget} onChange={(v) => up({ budget: v })} />
              </Prop>
              <Prop label="Status">
                <Select aria-label="Status" value={g.planStatus ?? "idea"} onChange={(e) => up({ planStatus: e.target.value as Goal["planStatus"] })}>
                  <option value="idea">Idea</option>
                  <option value="saving">Saving</option>
                  <option value="booked">Booked</option>
                  <option value="done">Done</option>
                </Select>
              </Prop>
            </>
          ) : (
            <>
              <Prop label="Source">
                <Select aria-label="Source" value={g.metric} onChange={(e) => up({ metric: e.target.value as Goal["metric"] })}>
                  <option value="mrr">Stripe · MRR</option>
                  <option value="students">Stripe · paying students</option>
                  <option value="revenue">Stripe · revenue this month</option>
                  <option value="tasks">Tasks done in a project</option>
                  <option value="collection">Collection items done</option>
                  <option value="manual">Manual entry</option>
                </Select>
              </Prop>
              {g.metric === "tasks" && (
                <Prop label="Project">
                  <Select aria-label="Project" value={g.projectId ?? ""} onChange={(e) => up({ projectId: e.target.value || null })}>
                    <option value="">—</option>
                    {s.projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </Select>
                </Prop>
              )}
              {g.metric === "collection" && (
                <Prop label="Collection">
                  <Select aria-label="Collection" value={g.collectionId ?? ""} onChange={(e) => up({ collectionId: e.target.value || null })}>
                    <option value="">—</option>
                    {s.collections.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                </Prop>
              )}
              {g.metric !== "tasks" && (
                <Prop label="Target">
                  <Num label="Target" value={g.target} onChange={(v) => up({ target: v ?? 0 })} />
                </Prop>
              )}
              <Prop label="Starting value">
                <Num label="Starting value" value={g.start} onChange={(v) => up({ start: v ?? 0 })} />
              </Prop>
              <Prop label="Unit">
                <Txt label="Unit" value={g.unit} onChange={(v) => up({ unit: v })} />
              </Prop>
              <Prop label="Deadline">
                <DateField label="Deadline" value={g.deadline} onChange={(v) => up({ deadline: v })} />
              </Prop>
              <Prop label="Pinned">
                <Check square checked={g.pinned} label="Pinned to Today" onChange={() => up({ pinned: !g.pinned })} />
              </Prop>
            </>
          )}
        </Props>
        {g.metric === "manual" && !someday && (
          <Section title="Log a value">
            <HStack
              as="form"
              gap={2}
              vAlign="center"
              onSubmit={(e) => {
                e.preventDefault();
                if (val == null) return;
                A.logGoal(g.id, val);
                setVal(null);
              }}
            >
              <StackItem size="fill">
                <NumberInput label="Value" isLabelHidden size="sm" width="100%" value={val} onChange={setVal} placeholder={`Current ${g.unit || "value"}`} />
              </StackItem>
              <Button size="sm" type="submit" label="Log" />
            </HStack>
            {[...g.log].reverse().slice(0, 6).map((l) => (
              <HStack key={l.date} gap={2} vAlign="center">
                <StackItem style={{ width: 90, flex: "none" }}>
                  <Text type="supporting" hasTabularNumbers>{formatDateDMY(l.date)}</Text>
                </StackItem>
                <Text type="supporting">{fmt(l.value)}</Text>
              </HStack>
            ))}
          </Section>
        )}
      </Body>
    </>
  );
}

/* ---------------------------------------------------------------- transaction */

const BigAmount = ({ amount, sign }: { amount: number; sign: "+" | "−" }) => (
  <Heading level={2} type="display-2" color={sign === "+" ? "accent" : "primary"}>{`${sign}$${money(amount, 2)}`}</Heading>
);

function TxPanel({ id, onClose }: { id: string; onClose: () => void }) {
  const live = useLive();
  const s = useHub();
  const t = live.transactions.find((x) => x.id === id);
  const local = s.expenses.find((x) => x.id === id);
  if (!t && !local) return <Gone onClose={onClose} />;
  if (local)
    return (
      <>
        <Head kind="Expense" onClose={onClose}>
          <IconButton label="Archive expense" tooltip="Archive" variant="ghost" icon={<Archive />} onClick={() => (A.archive("expenses", local.id, "Expense archived"), onClose())} />
        </Head>
        <Body>
          <BigAmount amount={local.amount} sign="−" />
          <MetadataList>
            <MetadataListItem label="Description">{local.description}</MetadataListItem>
            <MetadataListItem label="Date">{formatDateDMY(local.date)}</MetadataListItem>
            <MetadataListItem label="Category">{local.category}</MetadataListItem>
            <MetadataListItem label="Scope">{local.scope === "business" ? "Business" : "Personal"}</MetadataListItem>
            <MetadataListItem label="Recurring">{local.recurring ? "Monthly, auto-created on the 1st" : "No"}</MetadataListItem>
          </MetadataList>
        </Body>
      </>
    );
  const tx = t!;
  return (
    <>
      <Head kind="Transaction" onClose={onClose} />
      <Body>
        <BigAmount amount={Math.abs(tx.amount)} sign={tx.amount < 0 ? "−" : "+"} />
        <MetadataList>
          <MetadataListItem label="Description">{tx.description}</MetadataListItem>
          <MetadataListItem label="Date">{formatDateDMY(tx.date)}</MetadataListItem>
          <MetadataListItem label="Category">{tx.category}</MetadataListItem>
          <MetadataListItem label="Source">{(tx.source ?? "manual").replace(/^./, (c) => c.toUpperCase())}</MetadataListItem>
          {tx.originalCurrency ? <MetadataListItem label="Charged">{`${money(tx.originalAmount ?? 0, 0)} ${tx.originalCurrency.toUpperCase()} · rate ${tx.exchangeRate}`}</MetadataListItem> : null}
          <MetadataListItem label="Payer">{tx.payerEmail ?? "—"}</MetadataListItem>
          <MetadataListItem label="Student">
            <StudentLink txId={tx.id} studentId={tx.studentId} />
          </MetadataListItem>
        </MetadataList>
        <Text type="supporting">Stripe records are read-only here. They update automatically from the webhook.</Text>
      </Body>
    </>
  );
}
