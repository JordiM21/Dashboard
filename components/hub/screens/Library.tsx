"use client";

/**
 * Library: one place for everything you keep — notes (one folder per Area),
 * collections (lists with your own fields) and files of any type in folders
 * you make. Drop files anywhere to upload; drag notes and files onto a card
 * to move them, drag a card onto another card to reorder. Every card's icon
 * and colour is clickable; its ⋯ menu renames, moves and deletes.
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent, type ReactNode } from "react";
import { MagnifyingGlass, Plus, PushPin, ArrowSquareOut, FileText, Image as ImageIcon, ArrowLeft, NotePencil, DotsThree, UploadSimple, FolderPlus, SquaresFour, FileVideo, FilePdf, X, Hash, PencilSimple, Trash } from "@phosphor-icons/react";
import { useHub } from "@/lib/hub/store";
import { useLive } from "@/lib/hub/live";
import * as A from "@/lib/hub/actions";
import { toast } from "@/lib/hub/fx";
import { authFetch } from "@/lib/firebase/authFetch";
import { formatDateDMY } from "@/lib/hub/util";
import type { NoteType, Settings } from "@/lib/hub/types";
import type { ResourceFile, ResourceFolder } from "@/lib/types";
import { Toolbar, useArea, useShell } from "../Shell";
import { Empty, Fade, Segmented, AreaDot, IconByName, useDropdown, type MenuItem } from "../ui";
import { IconPicker, Popover, coverCss } from "../Customize";
import { CollectionView, NewCollection } from "./Collections";
import { VStack, HStack, StackItem } from "@astryxdesign/core/Layout";
import { Heading, Text } from "@astryxdesign/core/Text";
import { Card } from "@astryxdesign/core/Card";
import { Grid } from "@astryxdesign/core/Grid";
import { Button } from "@astryxdesign/core/Button";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Badge } from "@astryxdesign/core/Badge";
import { Icon } from "@astryxdesign/core/Icon";
import { Link } from "@astryxdesign/core/Link";
import { List, ListItem } from "@astryxdesign/core/List";
import { TextInput } from "@astryxdesign/core/TextInput";

/** What's open: the root (null), an Area's notes, a file folder, or a collection. */
type Open = null | `area:${string}` | `res:${string}` | `col:${string}`;
type Sort = NonNullable<Settings["librarySort"]>;

async function api(path: string, init: RequestInit): Promise<boolean> {
  const r = await authFetch(path, init).catch(() => null);
  if (!r?.ok) toast(r?.status === 401 ? "Sign in to change files" : "That didn’t save. Try again.");
  return !!r?.ok;
}
const json = (method: string, body: object): RequestInit => ({ method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const patchFolder = (id: string, body: Partial<ResourceFolder>) => api(`/api/resources/folders/${id}`, json("PATCH", body));
const latest = (...isos: (string | undefined)[]) => isos.reduce<string>((m, x) => (x && x > m ? x : m), "");

// ponytail: uploads go through the API route, so one request tops out at Vercel's ~4.5 MB body limit; upload straight to Storage if bigger files matter.
async function upload(files: FileList | File[], folderId: string | null): Promise<void> {
  const list = [...files];
  if (!list.length) return;
  const n = `${list.length} file${list.length === 1 ? "" : "s"}`;
  toast(`Uploading ${n}…`);
  const fd = new FormData();
  list.forEach((f) => fd.append("files", f));
  fd.append("folderId", folderId ?? "null");
  if (await api("/api/resources/files", { method: "POST", body: fd })) toast(`Uploaded ${n}`);
}

const fileIcon = (f: ResourceFile) => (f.mimeType.startsWith("image") ? ImageIcon : f.mimeType.startsWith("video") ? FileVideo : f.mimeType === "application/pdf" ? FilePdf : FileText);

type Card = { key: string; name: string; kind: string; count: number; updated: string; icon: string; color?: string; cover?: string; onIcon: (v: string) => void; onColor: (v: string) => void; menu: MenuItem[] };

export default function Library() {
  const s = useHub();
  const live = useLive();
  const { match, area, areas } = useArea();
  const { inspect, mobile } = useShell();
  const drop = useDropdown();
  const [q, setQ] = useState("");
  const [tag, setTag] = useState<string | null>(null);
  const [tagOpen, setTagOpen] = useState(false);
  const [tagQ, setTagQ] = useState("");
  const tagBtn = useRef<HTMLButtonElement>(null);
  /** [tag, uses] across notes, items and files, most used first. */
  const tagCounts = useMemo(() => {
    const m = new Map<string, number>();
    [...s.notes, ...s.items].filter((x) => !x.archivedAt).flatMap((x) => x.tags ?? []).concat(live.files.flatMap((f) => f.tags)).forEach((t) => m.set(t, (m.get(t) ?? 0) + 1));
    return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [s.notes, s.items, live.files]);
  const [open, setOpen] = useState<Open>(null);
  useEffect(() => {
    // Marketing's plans link straight to their folder.
    const folder = new URLSearchParams(location.search).get("folder");
    if (folder) setOpen(`res:${folder}`);
  }, []);
  const [type, setType] = useState<NoteType | "all">("all");
  const [creating, setCreating] = useState(false);
  const [editCol, setEditCol] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const sort: Sort = s.settings.librarySort ?? "manual";
  const order = s.settings.libraryOrder ?? [];

  const notes = useMemo(() => s.notes.filter((n) => !n.archivedAt && match(n.areaId)), [s.notes, match]);
  const cols = s.collections.filter((c) => !c.archivedAt && match(c.areaId));
  const folders = live.folders.filter((f) => !f.areaId || match(f.areaId));
  const resId = open?.startsWith("res:") ? open.slice(4) : null;
  const col = open?.startsWith("col:") ? s.collections.find((c) => c.id === open.slice(4)) : undefined;

  const newNote = () => inspect({ kind: "note", id: A.addNote({ title: "Untitled", areaId: open?.startsWith("area:") ? open.slice(5) : area === "all" ? "let" : area }).id });
  const newFolder = async () => {
    const name = prompt("Folder name")?.trim();
    if (name) await api("/api/resources/folders", json("POST", { name, parentId: resId }));
  };
  const pick = () => {
    const i = document.createElement("input");
    i.type = "file";
    i.multiple = true;
    i.onchange = () => i.files && upload(i.files, resId);
    i.click();
  };
  const addMenu = (e: React.MouseEvent) =>
    drop(e, [
      { label: "Note", icon: <NotePencil size={16} />, onClick: newNote },
      { label: "Upload files", icon: <UploadSimple size={16} />, onClick: pick },
      { label: "Folder", icon: <FolderPlus size={16} />, onClick: newFolder },
      { label: "Collection", icon: <SquaresFour size={16} />, onClick: () => setCreating(true) },
    ]);

  const moveFile = (id: string, folderId: string | null) => api(`/api/resources/files/${id}`, json("PATCH", { folderId }));
  const moveFolder = (id: string, parentId: string | null) => patchFolder(id, { parentId });
  /** "Move to <area>" entries, minus the current one. */
  const areaMoves = (current: string | null | undefined, set: (id: string | null) => void, everywhere = false): MenuItem[] => [
    { sep: true, label: "" },
    ...areas.filter((a) => a.id !== current).map((a) => ({ label: `Move to ${a.name}`, icon: <AreaDot area={a} />, onClick: () => set(a.id) })),
    ...(everywhere && current ? [{ label: "Show in every area", onClick: () => set(null) }] : []),
  ];
  /** "Into <folder>" entries; `skip` is the folder being moved (the API refuses cycles). */
  const folderMoves = (current: string | null, set: (id: string | null) => void, skip?: string): MenuItem[] => [
    { sep: true, label: "" },
    ...(current ? [{ label: "Move to top level", onClick: () => set(null) }] : []),
    ...live.folders.filter((f) => f.id !== current && f.id !== skip).map((f) => ({ label: `Into ${f.name}`, icon: <IconByName name={f.icon ?? "Folder"} size={16} />, onClick: () => set(f.id) })),
  ];
  const rename = (label: string, name: string, set: (v: string) => void) => {
    const t = prompt(label, name)?.trim();
    if (t) set(t);
  };

  /** Puts `from` where `to` sits among `keys` (the cards as shown) and switches to manual order. */
  const reorder = (from: string, to: string, keys: string[]) => {
    if (from === to || !keys.includes(from)) return;
    const next = keys.filter((k) => k !== from);
    next.splice(keys.indexOf(to), 0, from);
    A.setSettings({ librarySort: "manual", libraryOrder: [...next, ...order.filter((k) => !next.includes(k))] });
  };

  /** Drop targets: an Area folder takes notes; a file folder ("res:root" = top level) takes files and folders; a card takes other cards (reorder). Files from your computer upload wherever they land. */
  const target = (key: string, keys?: string[]) => ({
    onDragOver: (e: DragEvent) => (e.preventDefault(), e.stopPropagation(), setOver(key)),
    onDragLeave: () => setOver(null),
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setOver(null);
      const into = key === "res:root" ? null : key.slice(4);
      if (e.dataTransfer.files.length) return void upload(e.dataTransfer.files, key.startsWith("res:") ? into : resId);
      const id = e.dataTransfer.getData("text/plain");
      if (id.startsWith("card:") && keys) return reorder(id.slice(5), key, keys);
      if (id.startsWith("note:") && key.startsWith("area:")) A.updateNote(id.slice(5), { areaId: key.slice(5) });
      if (id.startsWith("file:") && key.startsWith("res:")) moveFile(id.slice(5), into);
      if (id.startsWith("card:res:") && key.startsWith("res:") && id.slice(9) !== into) moveFolder(id.slice(9), into);
    },
  });

  const n = q.toLowerCase();
  const has = (t?: string[]) => !tag || !!t?.includes(tag);
  const hits =
    q || tag
      ? {
          notes: notes.filter((x) => has(x.tags) && (x.title + " " + x.body + " " + (x.tags ?? []).join(" ")).toLowerCase().includes(n)),
          files: live.files.filter((f) => has(f.tags) && (f.title + " " + f.description + " " + f.tags.join(" ")).toLowerCase().includes(n)),
          items: s.items.filter((i) => !i.archivedAt && has(i.tags) && cols.some((c) => c.id === i.collectionId) && (i.title + " " + (i.tags ?? []).join(" ")).toLowerCase().includes(n)),
        }
      : null;

  /** Renames a tag everywhere, or removes it everywhere when `to` is null. */
  const retag = (from: string, to: string | null) => {
    const fix = (t?: string[]) => (t?.includes(from) ? [...new Set(t.flatMap((x) => (x === from ? (to ? [to] : []) : [x])))] : null);
    s.notes.forEach((x) => fix(x.tags) && A.updateNote(x.id, { tags: fix(x.tags)! }));
    s.items.forEach((x) => fix(x.tags) && A.updateItem(x.id, { tags: fix(x.tags)! }));
    live.files.forEach((f) => fix(f.tags) && api(`/api/resources/files/${f.id}`, json("PATCH", { tags: fix(f.tags) })));
    if (tag === from) setTag(to);
  };
  const tq = tagQ.trim().toLowerCase();
  const tagHits = tq ? tagCounts.filter(([t]) => t.toLowerCase().includes(tq)) : tagCounts.slice(0, 8);
  const tagPicker = (
    <>
      <Button ref={tagBtn} variant={tag ? "secondary" : "ghost"} icon={<Hash />} label={tag ?? "Tags"} aria-expanded={tagOpen} onClick={() => setTagOpen(!tagOpen)} />
      <Popover anchor={tagBtn.current} open={tagOpen} onClose={() => setTagOpen(false)} width={280}>
        <VStack gap={1}>
          <TextInput label="Search tags" isLabelHidden size="sm" width="100%" startIcon="search" placeholder="Search tags" hasAutoFocus value={tagQ} onChange={setTagQ} />
          {tag && <Button size="sm" variant="ghost" icon={<X />} label={`Clear #${tag}`} onClick={() => (setTag(null), setTagOpen(false))} />}
          <Text type="label" color="secondary">{tq ? `Matches · ${tagHits.length}` : "Most used"}</Text>
          <List density="compact" aria-label="Tags">
            {tagHits.map(([t, count]) => (
              <ListItem
                key={t}
                itemKey={t}
                isSelected={tag === t}
                onClick={() => (setTag(t), setTagOpen(false), setTagQ(""))}
                label={`#${t}`}
                endContent={
                  <HStack gap={0.5} vAlign="center">
                    <Text type="supporting" size="xsm" hasTabularNumbers>{String(count)}</Text>
                    <IconButton size="sm" variant="ghost" label={`Rename tag ${t}`} tooltip="Rename everywhere" icon={<PencilSimple />} onClick={(e) => (e.stopPropagation(), rename("Rename tag", t, (v) => retag(t, v)))} />
                    <IconButton size="sm" variant="ghost" label={`Remove tag ${t}`} tooltip="Remove from everything" icon={<Trash />} onClick={(e) => (e.stopPropagation(), confirm(`Remove the tag “${t}” from every note, item and file?`) && retag(t, null))} />
                  </HStack>
                }
              />
            ))}
          </List>
          {tagHits.length === 0 && <Text type="supporting">{tq ? `No tag “${tagQ.trim()}” yet. Add it from a note’s or item’s panel.` : "No tags yet. Add them from a note’s or item’s panel."}</Text>}
        </VStack>
      </Popover>
    </>
  );

  const Tags = ({ tags }: { tags?: string[] }) => <>{(tags ?? []).slice(0, 3).map((t) => <Badge key={t} label={`#${t}`} />)}</>;
  const When = ({ iso }: { iso?: string }) => (
    <StackItem className="t-meta" style={{ width: "calc(var(--spacing-12) * 1.75)", flex: "none", textAlign: "end" }}>
      <Text type="supporting" size="xsm" hasTabularNumbers>{iso ? formatDateDMY(iso) : ""}</Text>
    </StackItem>
  );

  const NoteRow = ({ id }: { id: string }) => {
    const x = s.notes.find((y) => y.id === id)!;
    const a = s.areas.find((y) => y.id === x.areaId);
    const project = s.projects.find((p) => p.id === x.projectId);
    return (
      <HStack as="button" className="task-row lib-row" gap={2} vAlign="center" draggable onDragStart={(e: DragEvent) => e.dataTransfer.setData("text/plain", "note:" + x.id)} onClick={() => inspect({ kind: "note", id: x.id })}>
        {x.pinned ? (
          <Icon icon={PushPin} size="sm" color="accent" />
        ) : (
          <HStack style={{ color: x.icon ? a?.color : "var(--color-text-secondary)" }}>
            <IconByName name={x.icon ?? "Note"} size={16} weight={x.icon ? "duotone" : "regular"} />
          </HStack>
        )}
        <StackItem size="fill">
          <VStack gap={0}>
            <Text weight="medium" maxLines={1}>{x.title}</Text>
            <Text type="supporting" maxLines={1}>{x.body.replace(/[#>*_\n-]+/g, " ").slice(0, 120) || "Empty"}</Text>
          </VStack>
        </StackItem>
        {x.link && <IconButton size="sm" variant="ghost" label={x.link.startsWith("obsidian:") ? "Open in Obsidian" : "Open link"} icon={<ArrowSquareOut />} onClick={(e) => (e.stopPropagation(), window.open(x.link!, x.link!.startsWith("obsidian:") ? "_self" : "_blank", "noreferrer"))} />}
        {project && (
          <StackItem className="t-meta" style={{ maxWidth: "calc(var(--spacing-12) * 3)" }}>
            <Text type="supporting" maxLines={1}>{project.title}</Text>
          </StackItem>
        )}
        <HStack className="t-meta" gap={1}>
          <Tags tags={x.tags} />
          <Badge label={x.type} />
        </HStack>
        <When iso={x.updatedAt} />
        <AreaDot area={a} />
      </HStack>
    );
  };

  const FileRow = ({ f }: { f: ResourceFile }) => (
    <HStack className="task-row lib-row" gap={2} vAlign="center" draggable onDragStart={(e: DragEvent) => e.dataTransfer.setData("text/plain", "file:" + f.id)}>
      <Icon icon={fileIcon(f)} size="sm" color="secondary" />
      <StackItem size="fill">
        <Link href={`/api/resources/files/${f.id}/content`} target="_blank" rel="noreferrer">
          {f.title}
        </Link>
      </StackItem>
      <HStack className="t-meta" gap={1}>
        <Tags tags={f.tags} />
      </HStack>
      <When iso={f.createdAt} />
      <IconButton
        size="sm"
        variant="ghost"
        label={`More for ${f.title}`}
        icon={<DotsThree />}
        onClick={(e) =>
          drop(e, [
            { label: "Rename", onClick: () => rename("Rename file", f.title, (title) => api(`/api/resources/files/${f.id}`, json("PATCH", { title }))) },
            {
              label: "Edit tags",
              onClick: () => {
                const t = prompt("Tags, comma separated", f.tags.join(", "));
                if (t != null) api(`/api/resources/files/${f.id}`, json("PATCH", { tags: [...new Set(t.split(",").map((x) => x.trim()).filter(Boolean))] }));
              },
            },
            ...folderMoves(f.folderId ?? null, (to) => moveFile(f.id, to)),
            { sep: true, label: "" },
            { label: "Delete", danger: true, onClick: () => confirm(`Delete “${f.title}” for good?`) && api(`/api/resources/files/${f.id}`, { method: "DELETE" }) },
          ])
        }
      />
    </HStack>
  );

  /** A card of rows with a label on top: pinned notes, search hits, loose files. */
  const RowCard = ({ label, icon, children }: { label: string; icon?: ReactNode; children: ReactNode }) => (
    <Card padding={2}>
      <VStack gap={0}>
        <HStack gap={1.5} vAlign="center" padding={2}>
          {icon}
          <Text type="label" color="secondary">{label}</Text>
        </HStack>
        {children}
      </VStack>
    </Card>
  );

  const folderCard = (f: ResourceFolder): Card => {
    const inside = live.files.filter((x) => x.folderId === f.id);
    return {
      key: "res:" + f.id,
      name: f.name,
      kind: "Folder",
      count: inside.length + live.folders.filter((x) => x.parentId === f.id).length,
      updated: latest(f.createdAt, ...inside.map((x) => x.updatedAt)),
      icon: f.icon ?? "Folder",
      color: f.color ?? s.areas.find((a) => a.id === f.areaId)?.color,
      onIcon: (icon) => patchFolder(f.id, { icon }),
      onColor: (color) => patchFolder(f.id, { color }),
      menu: [
        { label: "Rename", onClick: () => rename("Rename folder", f.name, (name) => patchFolder(f.id, { name })) },
        ...areaMoves(f.areaId, (areaId) => patchFolder(f.id, { areaId }), true),
        ...folderMoves(f.parentId, (to) => moveFolder(f.id, to), f.id),
        { sep: true, label: "" },
        { label: "Delete with everything inside", danger: true, onClick: () => confirm(`Delete “${f.name}” and every file in it for good?`) && api(`/api/resources/folders/${f.id}`, { method: "DELETE" }) },
      ],
    };
  };
  const rootCards: Card[] = [
    ...s.areas
      .filter((a) => a.active && !a.archivedAt && match(a.id))
      .map((a): Card => {
        const mine = notes.filter((x) => x.areaId === a.id);
        return {
          key: "area:" + a.id,
          name: a.name,
          kind: "Notes",
          count: mine.length,
          updated: latest(a.updatedAt, ...mine.map((x) => x.updatedAt)),
          icon: a.icon,
          color: a.color,
          onIcon: (icon) => A.updateArea(a.id, { icon }),
          onColor: (color) => A.updateArea(a.id, { color }),
          menu: [
            { label: "Rename area", onClick: () => rename("Rename area", a.name, (name) => A.updateArea(a.id, { name })) },
            { label: "New note here", icon: <NotePencil size={16} />, onClick: () => inspect({ kind: "note", id: A.addNote({ title: "Untitled", areaId: a.id }).id }) },
          ],
        };
      }),
    ...cols.map((c): Card => {
      const items = s.items.filter((i) => i.collectionId === c.id && !i.archivedAt);
      return {
        key: "col:" + c.id,
        name: c.name,
        kind: c.description || "Collection",
        count: items.length,
        updated: latest(c.updatedAt, ...items.map((i) => i.updatedAt)),
        icon: c.icon,
        color: c.color ?? s.areas.find((a) => a.id === c.areaId)?.color,
        cover: c.cover,
        onIcon: (icon) => A.updateCollection(c.id, { icon }),
        onColor: (color) => A.updateCollection(c.id, { color }),
        menu: [
          { label: "Rename", onClick: () => rename("Rename collection", c.name, (name) => A.updateCollection(c.id, { name })) },
          { label: "Edit fields", onClick: () => setEditCol(c.id) },
          ...areaMoves(c.areaId, (areaId) => areaId && A.updateCollection(c.id, { areaId })),
          { sep: true, label: "" },
          { label: "Delete", danger: true, onClick: () => A.archive("collections", c.id, `Deleted “${c.name}”`) },
        ],
      };
    }),
    ...folders.filter((f) => !f.parentId).map(folderCard),
  ];

  const rank = (k: string) => (order.includes(k) ? order.indexOf(k) : Infinity);
  const sorted = (cards: Card[]) =>
    [...cards].sort(sort === "name" ? (a, b) => a.name.localeCompare(b.name) : sort === "updated" ? (a, b) => b.updated.localeCompare(a.updated) : sort === "count" ? (a, b) => b.count - a.count : (a, b) => rank(a.key) - rank(b.key));

  const cardGrid = (raw: Card[]) => {
    const cards = sorted(raw);
    const keys = cards.map((c) => c.key);
    return (
      <Grid columns={{ minWidth: 200, repeat: "fill" }} gap={4} className="lib-grid">
        {cards.map((c) => (
          <VStack
            key={c.key}
            role="button"
            tabIndex={0}
            gap={1.5}
            className="folder"
            data-over={over === c.key}
            style={{ "--c": c.color } as CSSProperties}
            onClick={() => setOpen(c.key as Open)}
            onKeyDown={(e: React.KeyboardEvent) => e.key === "Enter" && e.target === e.currentTarget && setOpen(c.key as Open)}
            draggable
            onDragStart={(e: DragEvent) => e.dataTransfer.setData("text/plain", "card:" + c.key)}
            {...target(c.key, keys)}
          >
            {c.cover && <figure className="card-cover" style={{ background: coverCss(c.cover) }} aria-hidden />}
            <HStack onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
              <IconPicker icon={c.icon} color={c.color} size={34} onIcon={c.onIcon} onColor={c.onColor} label={`Icon and colour for ${c.name}`} />
            </HStack>
            <Heading level={3} maxLines={1}>{c.name}</Heading>
            <Text type="supporting" maxLines={1}>{c.kind}</Text>
            <Text className="count" hasTabularNumbers>{String(c.count)}</Text>
            <IconButton className="folder-more" size="sm" variant="ghost" label={`More for ${c.name}`} icon={<DotsThree />} onClick={(e) => (e.stopPropagation(), drop(e, c.menu))} />
          </VStack>
        ))}
      </Grid>
    );
  };
  /** One kind of thing per section, so it's clear where to look. Drag-reordering stays within a section. */
  const section = (label: string, hint: string, cards: Card[], add: { label: string; onClick: () => void }, extra?: ReactNode) => (
    <VStack as="section" gap={3}>
      <HStack gap={2} vAlign="center">
        <Heading level={2}>{label}</Heading>
        <Badge label={String(cards.length)} />
        <Text type="supporting" maxLines={1}>{hint}</Text>
        <StackItem size="fill">{null}</StackItem>
        <Button size="sm" variant="ghost" icon={<Plus />} label={add.label} onClick={add.onClick} />
      </HStack>
      {cards.length > 0 && cardGrid(cards)}
      {extra}
    </VStack>
  );

  const title = open?.startsWith("area:") ? s.areas.find((a) => a.id === open.slice(5))?.name : live.folders.find((f) => f.id === resId)?.name;
  const parent = live.folders.find((f) => f.id === resId)?.parentId ?? null;
  const inArea = open?.startsWith("area:") ? notes.filter((x) => x.areaId === open.slice(5) && (type === "all" || x.type === type)).sort((a, b) => Number(b.pinned) - Number(a.pinned) || (a.updatedAt < b.updatedAt ? 1 : -1)) : [];
  const files = live.files.filter((f) => (f.folderId ?? null) === resId);
  const pinned = notes.filter((x) => x.pinned);
  const editing = s.collections.find((c) => c.id === editCol);

  return (
    <>
      <Toolbar title="Library">
        <TextInput label="Search the library" isLabelHidden size="sm" width={260} startIcon="search" placeholder="Search notes, files, collections" value={q} onChange={setQ} />
        {tagPicker}
        <Button icon={<Plus />} label="Add" onClick={addMenu} />
      </Toolbar>
      <Fade k={open ?? (hits ? "q" : "root")}>
        <VStack gap={mobile ? 5 : 6} padding={mobile ? 4 : 8} maxWidth={1280} minHeight="70vh" {...(col || open?.startsWith("area:") ? {} : target(resId ? "res:" + resId : "res:root"))}>
          {hits ? (
            <>
              <Heading level={1} type="display-1">{[q && `“${q}”`, tag && `#${tag}`].filter(Boolean).join(" · ")}</Heading>
              <RowCard label={`Notes · ${hits.notes.length}`}>
                {hits.notes.map((x) => (
                  <NoteRow key={x.id} id={x.id} />
                ))}
              </RowCard>
              <RowCard label={`Collection items · ${hits.items.length}`}>
                {hits.items.map((i) => (
                  <HStack as="button" key={i.id} className="task-row lib-row" gap={2} vAlign="center" onClick={() => inspect({ kind: "item", id: i.id })}>
                    <StackItem size="fill">
                      <Text maxLines={1}>{i.title}</Text>
                    </StackItem>
                    <Tags tags={i.tags} />
                    <Text type="supporting">{s.collections.find((c) => c.id === i.collectionId)?.name ?? ""}</Text>
                  </HStack>
                ))}
              </RowCard>
              <RowCard label={`Files · ${hits.files.length}`}>
                {hits.files.map((f) => (
                  <FileRow key={f.id} f={f} />
                ))}
              </RowCard>
            </>
          ) : col ? (
            <CollectionView c={col} onBack={() => setOpen(null)} />
          ) : open ? (
            <>
              <HStack gap={2} vAlign="center" wrap="wrap">
                <IconButton label="Back" variant="ghost" icon={<ArrowLeft />} onClick={() => setOpen(resId && parent ? `res:${parent}` : null)} />
                <Heading level={1} type="display-1">{title ?? ""}</Heading>
                <StackItem size="fill">{null}</StackItem>
                {open.startsWith("area:") ? (
                  <>
                    <Segmented label="Type" size="sm" value={type} onChange={setType} options={[{ value: "all", label: "All" }, { value: "doc", label: "Docs" }, { value: "plan", label: "Plans" }, { value: "meeting", label: "Meetings" }, { value: "reference", label: "Reference" }]} />
                    <Button icon={<Plus />} label="Note" onClick={newNote} />
                  </>
                ) : (
                  <>
                    <Button variant="secondary" icon={<FolderPlus />} label="Folder" onClick={newFolder} />
                    <Button icon={<UploadSimple />} label="Upload" onClick={pick} />
                  </>
                )}
              </HStack>
              {resId && cardGrid(folders.filter((f) => f.parentId === resId).map(folderCard))}
              <Card padding={2}>
                <VStack gap={0}>
                  {inArea.map((x) => (
                    <NoteRow key={x.id} id={x.id} />
                  ))}
                  {resId && files.map((f) => <FileRow key={f.id} f={f} />)}
                  {inArea.length === 0 && (!resId || files.length === 0) && <Empty text={resId ? "Empty folder. Drop files here to upload." : "No notes here yet."} action={resId ? "Upload" : "New note"} onAction={resId ? pick : newNote} />}
                </VStack>
              </Card>
            </>
          ) : (
            <>
              <HStack gap={3} vAlign="end" wrap="wrap">
                <StackItem size="fill">
                  <VStack gap={1}>
                    <Heading level={1} type="display-1">Library</Heading>
                    <Text color="secondary">Notes, collections and files. Drop a file anywhere to upload, drag cards to reorder.</Text>
                  </VStack>
                </StackItem>
                <Segmented
                  label="Sort"
                  size="sm"
                  value={sort}
                  onChange={(librarySort) => A.setSettings({ librarySort })}
                  options={[{ value: "manual", label: "Manual" }, { value: "name", label: "Name" }, { value: "updated", label: "Updated" }, { value: "count", label: "Items" }]}
                />
              </HStack>
              {pinned.length > 0 && (
                <RowCard label={`Pinned · ${pinned.length}`} icon={<Icon icon={PushPin} size="xsm" color="accent" />}>
                  {pinned.map((x) => (
                    <NoteRow key={x.id} id={x.id} />
                  ))}
                </RowCard>
              )}
              {section("Notes", "One notebook per area", rootCards.filter((c) => c.key.startsWith("area:")), { label: "Note", onClick: newNote })}
              {section("Collections", "Lists with your own fields", rootCards.filter((c) => c.key.startsWith("col:")), { label: "Collection", onClick: () => setCreating(true) })}
              {section(
                "Folders",
                "Files you upload",
                rootCards.filter((c) => c.key.startsWith("res:")),
                { label: "Folder", onClick: newFolder },
                files.length > 0 && (
                  <RowCard label={`Loose files · ${files.length}`}>
                    {files.map((f) => (
                      <FileRow key={f.id} f={f} />
                    ))}
                  </RowCard>
                )
              )}
            </>
          )}
        </VStack>
      </Fade>
      <NewCollection open={creating} onClose={() => setCreating(false)} onCreated={(id) => setOpen(`col:${id}`)} />
      <NewCollection open={!!editing} onClose={() => setEditCol(null)} edit={editing} />
    </>
  );
}
