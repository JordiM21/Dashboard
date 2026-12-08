"use client";

/**
 * Collections (§5.8): one generic engine. A Collection is a name + field
 * schema; new list types need zero code. Opened from the Library, which
 * holds notes, files and collections in one place.
 */
import { useEffect, useState } from "react";
import { ArrowLeft, Plus, X, GameController, SlidersHorizontal } from "@phosphor-icons/react";
import { useHub } from "@/lib/hub/store";
import * as A from "@/lib/hub/actions";
import type { Collection, FieldDef, FieldType, Item } from "@/lib/hub/types";
import { useShell } from "../Shell";
import { Select, Empty, IconByName, ICONS, Segmented, Check } from "../ui";
import { CoverPicker, IconPicker, coverCss } from "../Customize";
import { VStack, HStack, StackItem } from "@astryxdesign/core/Layout";
import { Heading, Text } from "@astryxdesign/core/Text";
import { Card } from "@astryxdesign/core/Card";
import { ClickableCard } from "@astryxdesign/core/ClickableCard";
import { Grid } from "@astryxdesign/core/Grid";
import { Button } from "@astryxdesign/core/Button";
import { IconButton } from "@astryxdesign/core/IconButton";
import { ToggleButton } from "@astryxdesign/core/ToggleButton";
import { Token } from "@astryxdesign/core/Token";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Table } from "@astryxdesign/core/Table";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";

type Row = Item & Record<string, unknown>;

export function CollectionView({ c, onBack }: { c: Collection; onBack: () => void }) {
  const s = useHub();
  const { inspect, mobile } = useShell();
  const [title, setTitle] = useState("");
  const [over, setOver] = useState<string | null>(null);
  const items = s.items.filter((i) => i.collectionId === c.id && !i.archivedAt).sort((a, b) => Number(!!a.doneAt) - Number(!!b.doneAt) || (a.createdAt < b.createdAt ? 1 : -1));
  const boardField = c.fields.find((f) => f.key === c.boardField) ?? c.fields.find((f) => f.type === "select");
  const show = (f: FieldDef, v: unknown) => (v == null || v === "" ? "" : f.type === "checkbox" ? (v ? "✓" : "") : Array.isArray(v) ? v.join(", ") : f.type === "number" && /price|budget/i.test(f.key) ? `$${v}` : String(v));
  const open = (i: Item) => inspect({ kind: "item", id: i.id });
  const [editing, setEditing] = useState(false);

  return (
    <VStack gap={4}>
      {c.cover && <CoverPicker value={c.cover} onChange={(cover) => A.updateCollection(c.id, { cover })} height={150} />}
      <NewCollection open={editing} onClose={() => setEditing(false)} edit={c} />
      <HStack gap={2} vAlign="center" wrap="wrap">
        <IconButton variant="ghost" label="Back to library" icon={<ArrowLeft />} onClick={onBack} />
        <IconPicker icon={c.icon} color={c.color ?? s.areas.find((a) => a.id === c.areaId)?.color} size={44} onIcon={(icon) => A.updateCollection(c.id, { icon })} onColor={(color) => A.updateCollection(c.id, { color })} />
        <input className="input-bare display-xl inline-edit" style={{ width: `${Math.max(4, c.name.length + 1)}ch` }} value={c.name} onChange={(e) => A.updateCollection(c.id, { name: e.target.value })} aria-label="Collection name" />
        <Text type="supporting" color="secondary">{items.length} items</Text>
        <Button size="sm" variant="ghost" icon={<SlidersHorizontal />} label="Fields" onClick={() => setEditing(true)} />
        {!c.cover && <CoverPicker value={undefined} onChange={(cover) => A.updateCollection(c.id, { cover })} />}
        <Segmented
          label="View"
          size="sm"
          value={c.view}
          onChange={(v) => A.updateCollection(c.id, { view: v })}
          options={[{ value: "list", label: "List" }, { value: "grid", label: "Grid" }, ...(c.fields.some((f) => f.type === "select") ? [{ value: "board" as const, label: "Board" }] : [])]}
        />
        <StackItem size="fill" />
        <form
          style={{ width: mobile ? "100%" : "calc(var(--spacing-12) * 6)" }}
          onSubmit={(e) => {
            e.preventDefault();
            if (!title.trim()) return;
            A.addItem(c.id, title.trim(), {});
            setTitle("");
          }}
        >
          <TextInput label={`Add to ${c.name}`} isLabelHidden size="sm" width="100%" startIcon={<Plus />} placeholder={`Add to ${c.name}`} value={title} onChange={setTitle} />
        </form>
      </HStack>
      <textarea className="input-bare callout inline-edit project-desc" rows={1} value={c.description ?? ""} placeholder="Add a description…" onChange={(e) => A.updateCollection(c.id, { description: e.target.value })} aria-label="Collection description" />
      {items.length === 0 && <Empty text="Empty collection." />}

      {c.view === "list" && items.length > 0 && (
        <Card padding={4}>
          <Table
            data={items as Row[]}
            idKey="id"
            hasHover
            density="compact"
            columns={[
              { key: "title", header: "Title", renderCell: (i: Row) => <Button size="sm" variant="ghost" label={i.title} onClick={() => open(i)} /> },
              ...c.fields.map((f) => ({
                key: f.key,
                header: f.label,
                renderCell: (i: Row) =>
                  f.type === "checkbox" ? (
                    <Check square checked={!!i.values[f.key]} label={f.label} onChange={() => A.updateItem(i.id, { values: { [f.key]: !i.values[f.key] } })} />
                  ) : (
                    <Text color={i.doneAt ? "secondary" : "primary"}>{show(f, i.values[f.key])}</Text>
                  ),
              })),
            ]}
          />
        </Card>
      )}

      {c.view === "grid" && items.length > 0 && (
        <Grid columns={{ minWidth: 220, repeat: "fill" }} gap={3}>
          {items.map((i) => (
            <ClickableCard key={i.id} label={i.title} padding={0} onClick={() => open(i)} style={{ overflow: "hidden", opacity: i.doneAt ? 0.7 : 1 }}>
              <VStack gap={0}>
                <figure className="item-cover" style={{ background: coverCss(i.image) ?? undefined }}>
                  {!i.image && <IconByName name={c.icon} size={32} weight="duotone" />}
                </figure>
                <VStack gap={1.5} padding={3}>
                  <Text weight="semibold">{i.title}</Text>
                  <HStack gap={1} wrap="wrap">
                    {c.fields
                      .filter((f) => show(f, i.values[f.key]))
                      .slice(0, 3)
                      .map((f) => (
                        <Token key={f.key} size="sm" color={i.doneAt && f.key === c.doneField ? "green" : undefined} label={f.type === "checkbox" ? f.label : show(f, i.values[f.key])} />
                      ))}
                  </HStack>
                </VStack>
              </VStack>
            </ClickableCard>
          ))}
        </Grid>
      )}

      {c.view === "board" && boardField && items.length > 0 && (
        <section className="board" style={{ gridTemplateColumns: `repeat(${(boardField.options?.length ?? 0) + 1}, minmax(200px, 1fr))`, overflowX: "auto" }}>
          {[...(boardField.options ?? []), ""].map((opt) => {
            const col = items.filter((i) => (i.values[boardField.key] ?? "") === opt);
            if (!opt && col.length === 0) return null;
            return (
              <section
                key={opt || "none"}
                className="board-col"
                data-over={over === opt}
                onDragOver={(e) => (e.preventDefault(), setOver(opt))}
                onDragLeave={() => setOver(null)}
                onDrop={(e) => {
                  setOver(null);
                  A.updateItem(e.dataTransfer.getData("text/plain"), { values: { [boardField.key]: opt } });
                }}
              >
                <HStack gap={2} vAlign="center" style={{ padding: "0 var(--spacing-1)" }}>
                  <Heading level={4}>{opt || "No " + boardField.label.toLowerCase()}</Heading>
                  <Text type="supporting" color="secondary">{col.length}</Text>
                </HStack>
                {col.map((i) => (
                  <button key={i.id} className="board-card" draggable onDragStart={(e) => e.dataTransfer.setData("text/plain", i.id)} onClick={() => open(i)}>
                    <Text weight="medium">{i.title}</Text>
                  </button>
                ))}
              </section>
            );
          })}
        </section>
      )}
    </VStack>
  );
}
const TYPES: FieldType[] = ["text", "number", "select", "multiselect", "date", "checkbox", "url", "image"];

/** Create a collection, or edit an existing one's name, icon and field schema (existing values survive: field keys never change). */
export function NewCollection({ open, onClose, onCreated, edit }: { open: boolean; onClose: () => void; onCreated?: (id: string) => void; edit?: Collection }) {
  const s = useHub();
  const [name, setName] = useState("");
  const [areaId, setAreaId] = useState("hobbies");
  const [icon, setIcon] = useState("GameController");
  const [fields, setFields] = useState<(FieldDef & { opts?: string })[]>([]);
  useEffect(() => {
    if (!open) return;
    setName(edit?.name ?? "");
    setAreaId(edit?.areaId ?? (s.ui.area === "all" ? "hobbies" : s.ui.area));
    setIcon(edit?.icon ?? "GameController");
    setFields(edit ? edit.fields.map((f) => ({ ...f, opts: f.options?.join(", ") })) : [{ key: "", label: "Status", type: "select", opts: "To do, Doing, Done" }]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, edit?.id]);
  const save = () => {
    if (!name.trim()) return;
    const defs: FieldDef[] = fields
      .filter((f) => f.label.trim())
      .map((f) => ({ key: f.key || f.label.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_"), label: f.label.trim(), type: f.type, ...(f.type === "select" || f.type === "multiselect" ? { options: (f.opts ?? "").split(",").map((o) => o.trim()).filter(Boolean) } : {}) }));
    const firstSelect = defs.find((f) => f.type === "select");
    const keepDone = edit?.doneField && defs.some((f) => f.key === edit.doneField);
    const done = keepDone ? { doneField: edit!.doneField, doneValue: edit!.doneValue } : { doneField: firstSelect?.options?.includes("Done") ? firstSelect.key : undefined, doneValue: "Done" };
    const boardField = edit?.boardField && defs.some((f) => f.key === edit.boardField) ? edit.boardField : firstSelect?.key;
    if (edit) A.updateCollection(edit.id, { name: name.trim(), areaId, icon, fields: defs, boardField, ...done });
    else onCreated?.(A.addCollection({ name: name.trim(), areaId, icon, fields: defs, view: "list", boardField, ...done }).id);
    onClose();
  };
  return (
    <Dialog isOpen={open} onOpenChange={(o) => !o && onClose()} purpose="form" width={640}>
      <DialogHeader title={edit ? "Edit collection" : "New collection"} onOpenChange={(o) => !o && onClose()} />
      <VStack gap={4} padding={5}>
        <HStack gap={3} vAlign="end">
          <StackItem size="fill">
            <TextInput label="Name" width="100%" value={name} onChange={setName} placeholder="Board games, Recipes…" />
          </StackItem>
          <VStack gap={1} style={{ width: "calc(var(--spacing-12) * 3.5)", flex: "none" }}>
            <Text type="label">Area</Text>
            <Select aria-label="Area" value={areaId} onChange={(e) => setAreaId(e.target.value)}>
              {s.areas.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </Select>
          </VStack>
        </HStack>
        <VStack gap={1}>
          <Text type="label">Icon</Text>
          <HStack gap={1} wrap="wrap">
            {Object.keys(ICONS).map((k) => (
              <ToggleButton key={k} size="sm" label={k} isIconOnly icon={<IconByName name={k} />} isPressed={icon === k} onPressedChange={() => setIcon(k)} />
            ))}
          </HStack>
        </VStack>
        <VStack gap={2}>
          <Text type="label">Fields</Text>
          {fields.map((f, i) => (
            <HStack key={i} gap={2} vAlign="center">
              <StackItem size="fill">
                <TextInput label="Field name" isLabelHidden size="sm" width="100%" placeholder="Field name" value={f.label} onChange={(v) => setFields(fields.map((x, j) => (j === i ? { ...x, label: v } : x)))} />
              </StackItem>
              <Select aria-label="Field type" style={{ width: 140 }} value={f.type} onChange={(e) => setFields(fields.map((x, j) => (j === i ? { ...x, type: e.target.value as FieldType } : x)))}>
                {TYPES.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </Select>
              {(f.type === "select" || f.type === "multiselect") && (
                <StackItem size="fill">
                  <TextInput label="Options" isLabelHidden size="sm" width="100%" placeholder="Options, comma separated" value={f.opts ?? ""} onChange={(v) => setFields(fields.map((x, j) => (j === i ? { ...x, opts: v } : x)))} />
                </StackItem>
              )}
              <IconButton size="sm" variant="ghost" label="Remove field" icon={<X />} onClick={() => setFields(fields.filter((_, j) => j !== i))} />
            </HStack>
          ))}
          <HStack>
            <Button size="sm" variant="secondary" icon={<Plus />} label="Field" onClick={() => setFields([...fields, { key: "", label: "", type: "text" }])} />
          </HStack>
        </VStack>
        <HStack gap={3} vAlign="center">
          <StackItem size="fill">
            <Text type="supporting" color="secondary">A select field with a “Done” option counts toward goals.</Text>
          </StackItem>
          <Button variant="primary" icon={<GameController />} label={edit ? "Save" : "Create"} onClick={save} isDisabled={!name.trim()} />
        </HStack>
      </VStack>
    </Dialog>
  );
}
