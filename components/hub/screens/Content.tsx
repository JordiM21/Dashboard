"use client";

/**
 * Content: the pipeline from idea to published post. It's a Collection with a fixed id, so its stages,
 * formats, platforms and any extra field are edited with the same Fields dialog as every collection,
 * items open in the Inspector, a goal can count what's published, and the Brain export already covers it.
 */
import { useMemo, useState } from "react";
import { ArrowRight, Lightbulb, Plus, SlidersHorizontal } from "@phosphor-icons/react";
import { useHub } from "@/lib/hub/store";
import * as A from "@/lib/hub/actions";
import { toast } from "@/lib/hub/fx";
import { formatDateDMY } from "@/lib/hub/util";
import type { FieldDef, Item } from "@/lib/hub/types";
import { Toolbar, useShell } from "../Shell";
import { Empty, Fade, Segmented, Select } from "../ui";
import { NewCollection } from "./Collections";
import { VStack, HStack, StackItem } from "@astryxdesign/core/Layout";
import { Heading, Text } from "@astryxdesign/core/Text";
import { Card } from "@astryxdesign/core/Card";
import { Button } from "@astryxdesign/core/Button";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Token } from "@astryxdesign/core/Token";
import { TextInput } from "@astryxdesign/core/TextInput";
import { TextArea } from "@astryxdesign/core/TextArea";
import { Table } from "@astryxdesign/core/Table";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";

export const CONTENT_ID = "content-pipeline";

const SETUP: FieldDef[] = [
  { key: "stage", label: "Stage", type: "select", options: ["Idea", "Scripting", "Producing", "Editing", "Ready", "Scheduled", "Published"] },
  { key: "format", label: "Format", type: "select", options: ["Video", "Reel", "Short", "Image", "Carousel", "Post", "Story"] },
  { key: "platforms", label: "Platforms", type: "multiselect", options: ["Instagram", "TikTok", "Facebook", "YouTube", "WhatsApp"] },
  { key: "pillar", label: "Pillar", type: "select", options: ["Tips", "Student wins", "Behind the scenes", "Promo", "Fun"] },
  { key: "publish", label: "Publish date", type: "date" },
  { key: "hook", label: "Hook", type: "text" },
];

const setup = () => A.addCollection({ id: CONTENT_ID, name: "Content", areaId: "let", icon: "FilmSlate", fields: SETUP, view: "board", boardField: "stage", doneField: "stage", doneValue: "Published" });

type Row = Item & Record<string, unknown>;
const pick = { width: "calc(var(--spacing-12) * 3)", flex: "none" };
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const asList = (v: unknown): string[] => (Array.isArray(v) ? v : v == null || v === "" ? [] : [String(v)]);

export default function Content() {
  const s = useHub();
  const { inspect } = useShell();
  const c = s.collections.find((x) => x.id === CONTENT_ID && !x.archivedAt);
  const [q, setQ] = useState("");
  const [filters, setFilters] = useState<Record<string, string>>({}); // field key (or "tags") -> value
  const [over, setOver] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [fields, setFields] = useState(false);
  const [storm, setStorm] = useState(false);

  const items = useMemo(() => s.items.filter((i) => i.collectionId === CONTENT_ID && !i.archivedAt), [s.items]);
  const stage = c?.fields.find((f) => f.key === c.boardField) ?? c?.fields.find((f) => f.type === "select");
  const stages = stage?.options ?? [];
  const facets = c?.fields.filter((f) => f !== stage && (f.type === "select" || f.type === "multiselect")) ?? [];
  const dates = c?.fields.filter((f) => f.type === "date") ?? [];
  const tags = useMemo(() => [...new Set(items.flatMap((i) => i.tags ?? []))].sort(), [items]);

  const n = norm(q.trim());
  const shown = items.filter(
    (i) =>
      (!n || norm([i.title, i.description, ...Object.values(i.values).flatMap(asList), ...(i.tags ?? [])].join(" ")).includes(n)) &&
      Object.entries(filters).every(([k, v]) => !v || (k === "tags" ? i.tags ?? [] : asList(i.values[k])).includes(v))
  );

  if (!c || !stage)
    return (
      <>
        <Toolbar areas={false} title="Content" />
        <Fade className="canvas">
          <Empty text="Plan videos, images and posts from first idea to published. Stages, formats and platforms are yours to change." action="Set up the pipeline" onAction={setup} />
        </Fade>
      </>
    );

  const add = (t: string, extra: Record<string, unknown> = {}) => A.addItem(c.id, t, { [stage.key]: stages[0] ?? "", ...extra });
  const move = (id: string, to: string) => A.updateItem(id, { values: { [stage.key]: to } });
  const open = (i: Item) => inspect({ kind: "item", id: i.id });
  const chips = (i: Item) => [...facets.flatMap((f) => asList(i.values[f.key])), ...(i.tags ?? []).map((t) => `#${t}`)];
  const when = (i: Item) => dates.map((f) => i.values[f.key]).find(Boolean) as string | undefined;
  const view = c.view === "list" ? "list" : "board";

  return (
    <>
      <Toolbar areas={false} title="Content">
        <Button icon={<Lightbulb />} label="Brainstorm" onClick={() => setStorm(true)} />
        <Button variant="ghost" icon={<SlidersHorizontal />} label="Fields" onClick={() => setFields(true)} />
      </Toolbar>
      <Fade className="canvas">
        <VStack gap={4}>
          <HStack gap={2} vAlign="center" wrap="wrap">
            <form onSubmit={(e) => (e.preventDefault(), title.trim() && (add(title.trim()), setTitle("")))}>
              <TextInput label="New idea" isLabelHidden size="sm" width={260} startIcon={<Plus />} placeholder={`New idea in ${stages[0] ?? "the pipeline"}`} value={title} onChange={setTitle} />
            </form>
            <TextInput label="Search content" isLabelHidden size="sm" width={200} startIcon="search" type="search" placeholder="Search" value={q} onChange={setQ} />
            {facets.map((f) => (
              <Select key={f.key} style={pick} aria-label={f.label} value={filters[f.key] ?? ""} onChange={(e) => setFilters({ ...filters, [f.key]: e.target.value })}>
                <option value="">{`Any ${f.label.toLowerCase()}`}</option>
                {f.options?.map((o) => <option key={o}>{o}</option>)}
              </Select>
            ))}
            {tags.length > 0 && (
              <Select style={pick} aria-label="Tag" value={filters.tags ?? ""} onChange={(e) => setFilters({ ...filters, tags: e.target.value })}>
                <option value="">Any tag</option>
                {tags.map((t) => <option key={t}>{t}</option>)}
              </Select>
            )}
            <StackItem size="fill" />
            <Segmented label="View" size="sm" value={view} onChange={(v) => A.updateCollection(c.id, { view: v })} options={[{ value: "board", label: "Board" }, { value: "list", label: "List" }]} />
          </HStack>

          {view === "board" ? (
            <section className="board" style={{ gridTemplateColumns: `repeat(${stages.length}, minmax(220px, 1fr))`, overflowX: "auto" }}>
              {stages.map((st, k) => {
                const col = shown.filter((i) => (i.values[stage.key] || stages[0]) === st);
                const next = stages[k + 1];
                return (
                  <section
                    key={st}
                    className="board-col"
                    aria-label={st}
                    data-over={over === st}
                    onDragOver={(e) => (e.preventDefault(), setOver(st))}
                    onDragLeave={() => setOver(null)}
                    onDrop={(e) => (setOver(null), move(e.dataTransfer.getData("text/plain"), st))}
                  >
                    <HStack gap={2} vAlign="center">
                      <StackItem size="fill"><Heading level={4}>{st}</Heading></StackItem>
                      <Text type="supporting" color="secondary">{String(col.length)}</Text>
                    </HStack>
                    {col.map((i) => (
                      <VStack as="article" key={i.id} className="board-card" gap={1.5} draggable onDragStart={(e) => e.dataTransfer.setData("text/plain", i.id)}>
                        <HStack gap={1} vAlign="start">
                          <StackItem size="fill">
                            <VStack as="button" gap={0} style={{ textAlign: "start" }} onClick={() => open(i)}><Text weight="medium">{i.title || "Untitled"}</Text></VStack>
                          </StackItem>
                          {next && <IconButton size="sm" variant="ghost" label={`Move to ${next}`} tooltip={`Move to ${next}`} icon={<ArrowRight />} onClick={() => (move(i.id, next), toast(`Moved to ${next}`, { undo: () => move(i.id, st) }))} />}
                        </HStack>
                        {when(i) && <Text type="supporting" size="xsm">{formatDateDMY(when(i)!)}</Text>}
                        {chips(i).length > 0 && (
                          <HStack gap={1} wrap="wrap">
                            {chips(i).map((t) => <Token key={t} size="sm" label={t} />)}
                          </HStack>
                        )}
                      </VStack>
                    ))}
                  </section>
                );
              })}
            </section>
          ) : shown.length ? (
            <Card padding={4}>
              <Table
                data={shown as Row[]}
                idKey="id"
                hasHover
                density="compact"
                columns={[
                  { key: "title", header: "Title", renderCell: (i: Row) => <Button size="sm" variant="ghost" label={i.title || "Untitled"} onClick={() => open(i)} /> },
                  { key: "stage", header: stage.label, renderCell: (i: Row) => <Text>{String(i.values[stage.key] || stages[0] || "")}</Text> },
                  ...facets.map((f) => ({ key: f.key, header: f.label, renderCell: (i: Row) => <Text>{asList(i.values[f.key]).join(", ")}</Text> })),
                  ...dates.map((f) => ({ key: f.key, header: f.label, renderCell: (i: Row) => <Text>{i.values[f.key] ? formatDateDMY(String(i.values[f.key])) : ""}</Text> })),
                  { key: "tags", header: "Tags", renderCell: (i: Row) => <Text>{(i.tags ?? []).join(", ")}</Text> },
                ]}
              />
            </Card>
          ) : (
            <Empty text={items.length ? "Nothing matches these filters." : "No ideas yet. Brainstorm a few."} />
          )}
        </VStack>
      </Fade>
      <NewCollection open={fields} onClose={() => setFields(false)} edit={c} />
      <Brainstorm open={storm} onClose={() => setStorm(false)} into={stages[0] ?? "the pipeline"} onAdd={(lines, t) => lines.forEach((l) => A.updateItem(add(l).id, { tags: t }))} />
    </>
  );
}

/** Dump ideas fast: one per line, all land in the first stage with the same tags. */
function Brainstorm({ open, onClose, into, onAdd }: { open: boolean; onClose: () => void; into: string; onAdd: (lines: string[], tags: string[]) => void }) {
  const [text, setText] = useState("");
  const [tags, setTags] = useState("");
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const save = () => {
    onAdd(lines, tags.split(",").map((t) => t.trim()).filter(Boolean));
    toast(`${lines.length} idea${lines.length === 1 ? "" : "s"} added to ${into}`);
    setText("");
    onClose();
  };
  return (
    <Dialog isOpen={open} onOpenChange={(o) => !o && onClose()} purpose="form" width={560}>
      <DialogHeader title="Brainstorm" onOpenChange={(o) => !o && onClose()} />
      <VStack gap={4} padding={5}>
        <TextArea label="Ideas, one per line" rows={8} width="100%" value={text} onChange={setText} placeholder={"3 phrases kids mix up\nStudent of the month reel\nBehind the scenes: lesson prep"} />
        <TextInput label="Tags for all of them (optional)" width="100%" value={tags} onChange={setTags} placeholder="halloween, parents" />
        <HStack gap={3} vAlign="center">
          <StackItem size="fill">
            <Text type="supporting" color="secondary">{`They go to ${into}.`}</Text>
          </StackItem>
          <Button variant="primary" label={lines.length ? `Add ${lines.length}` : "Add"} isDisabled={!lines.length} onClick={save} />
        </HStack>
      </VStack>
    </Dialog>
  );
}
