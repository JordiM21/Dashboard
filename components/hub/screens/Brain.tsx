"use client";

/**
 * Brain: the dashboard's window onto the Markdown folder Claude reads. scripts/exportBrain.ts writes
 * the folder on Jordi's PC and copies it to Firestore (`hub_brain_files`, `hub_brain/status`), since
 * this page runs on Vercel and can't see the PC. Records are edited on their own screens; the only
 * thing written from here is the conversation with Claude (BrainMessages).
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { collection, doc, onSnapshot } from "firebase/firestore";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ArrowLeft, FileText, Folder, Image as ImageIcon, type Icon } from "@phosphor-icons/react";
import { db } from "@/lib/firebase/client";
import { useAuth } from "@/lib/firebase/AuthContext";
import { ago } from "@/lib/connections/ago";
import { formatDateDMY } from "@/lib/hub/util";
import BrainMessages from "../BrainMessages";
import { Toolbar, useShell } from "../Shell";
import { Empty, Fade, Segmented } from "../ui";
import { VStack, HStack, StackItem } from "@astryxdesign/core/Layout";
import { Heading, Text } from "@astryxdesign/core/Text";
import { Card } from "@astryxdesign/core/Card";
import { Grid } from "@astryxdesign/core/Grid";
import { Button } from "@astryxdesign/core/Button";
import { Badge } from "@astryxdesign/core/Badge";
import { Icon as PhIcon } from "@astryxdesign/core/Icon";
import { Skeleton } from "@astryxdesign/core/Skeleton";
import { TextInput } from "@astryxdesign/core/TextInput";

type BrainFile = { path: string; content: string | null; bytes: number; modified: string };
type BrainTask = { id: string; name: string; when: string; folder: string; hours: number; prompt: string; lastRun: string | null; lastFile: string | null };
type Status = { exportedAt: string; ms: number; dir: string; files: number; bytes: number; tasks: BrainTask[] };

const when = (iso: string) => `${formatDateDMY(iso)} ${new Date(iso).toTimeString().slice(0, 5)}`;
const kb = (n: number) => (n < 1024 ? `${n} B` : `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} KB`);

/** Splits the export's `---` front-matter (one JSON value per line) from the body. */
function parse(content: string): { meta: Record<string, unknown>; body: string } {
  const m = content.match(/^---\n([\s\S]*?)\n---\n/);
  if (!m) return { meta: {}, body: content };
  const meta = Object.fromEntries(
    m[1].split("\n").map((l) => {
      const i = l.indexOf(": ");
      try {
        return [l.slice(0, i), JSON.parse(l.slice(i + 2))];
      } catch {
        return [l.slice(0, i), l.slice(i + 2)];
      }
    })
  );
  return { meta, body: content.slice(m[0].length) };
}

/** Resolves a link inside a file (e.g. `../students/x.md`) to a Brain path. */
function resolve(from: string, href: string): string {
  const out = from.split("/").slice(0, -1);
  for (const seg of href.split("/")) seg === ".." ? out.pop() : seg !== "." && out.push(seg);
  return out.join("/");
}

const KINDS: Record<string, string> = { activity: "Activity", daily: "Daily close", briefs: "Morning brief", weekly: "Weekly review", monthly: "Monthly report" };

export default function Brain() {
  const [files, setFiles] = useState<BrainFile[] | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [err, setErr] = useState("");
  const [sel, setSel] = useState("NOW.md");
  const [open, setOpen] = useState(false); // mobile: viewer replaces the list
  const [tab, setTab] = useState<"register" | "folders">("register");
  const [q, setQ] = useState("");

  const { user, loading } = useAuth();

  useEffect(() => {
    if (!user) return;
    const fail = (e: Error) => setErr(e.message);
    const a = onSnapshot(collection(db, "hub_brain_files"), (s) => setFiles(s.docs.map((d) => d.data() as BrainFile)), fail);
    const b = onSnapshot(doc(db, "hub_brain", "status"), (s) => setStatus((s.data() as Status) ?? null), fail);
    return () => (a(), b());
  }, [user]);

  const byPath = useMemo(() => new Map((files ?? []).map((f) => [f.path, f])), [files]);
  const pick = (p: string) => (setSel(p), setOpen(true));

  if (!loading && !user && !files) return <Shell><Empty text="Sign in to see your Brain." /></Shell>;
  if (err) return <Shell><Empty text={`Couldn't load the Brain: ${err}`} /></Shell>;
  if (!files || !status)
    return <Shell>{files && !status ? <Empty text="Nothing synced yet. Run npm run brain in the dashboard folder on your PC." /> : <Skeleton height={320} />}</Shell>;

  const sections = ["areas", "business", "journal"].map((s) => ({ s, n: files.filter((f) => f.path.startsWith(`${s}/`)).length }));

  return (
    <Shell>
      <BrainMessages />

      <Card padding={5}>
        <VStack gap={4}>
          <HStack gap={2} vAlign="center" wrap="wrap">
            <StackItem size="fill">
              <Heading level={2}>Sync</Heading>
            </StackItem>
            <Text type="supporting" className="mono">{status.dir}</Text>
          </HStack>
          <Grid columns={{ minWidth: 150, repeat: "fit" }} gap={3}>
            <Stat label="Last synced" value={ago(status.exportedAt)} sub={`${when(status.exportedAt)} · took ${(status.ms / 1000).toFixed(1)} s`} />
            <Stat label="Files" value={String(status.files)} sub={sections.map((x) => `${x.n} ${x.s}`).join(" · ")} />
            <Stat label="Size" value={kb(status.bytes)} sub="Markdown, read by Claude" />
            <Stat label="Kept fresh by" value="brain:watch" sub="Runs on your PC, re-syncs ~3 s after any change" />
          </Grid>
        </VStack>
      </Card>

      <Card padding={5}>
        <VStack gap={4}>
          <HStack gap={2} vAlign="center" wrap="wrap">
            <Heading level={2}>Scheduled tasks</Heading>
            <Text type="supporting">Claude writes these into journal/ on your PC</Text>
          </HStack>
          <Grid columns={{ minWidth: 150, repeat: "fit" }} gap={3}>
            {status.tasks.map((t) => {
              const late = t.lastRun && Date.now() - Date.parse(t.lastRun) > t.hours * 3600e3;
              return (
                <Card key={t.id} variant="muted" padding={4}>
                  <VStack gap={1.5}>
                    <HStack gap={1.5} vAlign="center" wrap="wrap">
                      <StackItem size="fill">
                        <Heading level={3}>{t.name}</Heading>
                      </StackItem>
                      <Badge variant={!t.lastRun ? "neutral" : late ? "warning" : "success"} label={!t.lastRun ? "Not run yet" : late ? "Late" : "On time"} />
                    </HStack>
                    <Text type="supporting">{t.when}</Text>
                    <Text size="sm">{t.lastRun ? `Last run ${ago(t.lastRun).toLowerCase()} · ${when(t.lastRun)}` : `Output goes to ${t.folder}/`}</Text>
                    {t.lastFile && (
                      <HStack>
                        <Button size="sm" variant="secondary" label="Open latest" onClick={() => pick(t.lastFile!)} />
                      </HStack>
                    )}
                  </VStack>
                </Card>
              );
            })}
          </Grid>
        </VStack>
      </Card>

      <Card padding={5} className="brain-split" data-open={open}>
        <VStack className="brain-nav" gap={2}>
          <VStack className="brain-head" gap={2}>
            <TextInput label="Search the Brain" isLabelHidden size="sm" width="100%" startIcon="search" type="search" value={q} onChange={setQ} placeholder="Search every file…" />
            {q.trim().length < 2 && <Segmented label="Browse" size="sm" value={tab} onChange={setTab} options={[{ value: "register", label: "Register" }, { value: "folders", label: "Folders" }]} />}
          </VStack>
          {q.trim().length >= 2 ? <Search files={files} q={q.trim()} sel={sel} pick={pick} /> : tab === "register" ? <Register files={files} sel={sel} pick={pick} /> : <Tree files={files} sel={sel} pick={pick} />}
        </VStack>
        <VStack className="brain-view" gap={3}>
          <HStack className="brain-back">
            <Button size="sm" variant="ghost" icon={<ArrowLeft />} label="Back" onClick={() => setOpen(false)} />
          </HStack>
          <Viewer file={byPath.get(sel)} path={sel} go={(p) => byPath.has(p) && pick(p)} />
        </VStack>
      </Card>
    </Shell>
  );
}

function Shell({ children }: { children: ReactNode }) {
  const { mobile } = useShell();
  return (
    <>
      <Toolbar areas={false} title="Brain" />
      <Fade>
        <VStack gap={mobile ? 4 : 6} padding={mobile ? 4 : 8} maxWidth={1280}>
          {children}
        </VStack>
      </Fade>
    </>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <Card variant="muted" padding={4}>
      <VStack gap={0.5}>
        <Text type="label" color="secondary">{label}</Text>
        <Heading level={3} type="display-3">{value}</Heading>
        <Text type="supporting">{sub}</Text>
      </VStack>
    </Card>
  );
}

/** One clickable line in the file browser. */
function Row({ icon, label, end, current, onClick }: { icon: Icon; label: ReactNode; end?: ReactNode; current?: boolean; onClick: () => void }) {
  return (
    <HStack as="button" className="brain-row" gap={1.5} vAlign="center" aria-current={current} onClick={onClick}>
      <PhIcon icon={icon} size="xsm" color="secondary" />
      <StackItem size="fill">{label}</StackItem>
      {end}
    </HStack>
  );
}

/** journal/ grouped by day, newest first: what happened (activity) next to what Claude made of it. */
function Register({ files, sel, pick }: { files: BrainFile[]; sel: string; pick: (p: string) => void }) {
  const days = useMemo(() => {
    const m = new Map<string, BrainFile[]>();
    for (const f of files.filter((x) => x.path.startsWith("journal/"))) {
      const name = f.path.split("/").pop()!;
      const date = /^\d{4}-\d{2}-\d{2}/.test(name) ? name.slice(0, 10) : f.modified.slice(0, 10);
      (m.get(date) ?? m.set(date, []).get(date)!).push(f);
    }
    return [...m].sort(([a], [b]) => (a < b ? 1 : -1));
  }, [files]);
  if (!days.length) return <Empty text="No journal entries yet." />;
  return (
    <VStack gap={3}>
      {days.map(([date, fs]) => (
        <VStack key={date} gap={1}>
          <Text type="label" color="secondary">{`${new Date(`${date}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short" })} ${formatDateDMY(date)}`}</Text>
          {fs.map((f) => {
            const kind = f.path.split("/")[1];
            const events = kind === "activity" && f.content ? parse(f.content).meta.events : null;
            return <Row key={f.path} icon={FileText} label={<Text>{KINDS[kind] ?? kind}</Text>} end={events != null && <Text type="supporting">{`${String(events)} ${events === 1 ? "change" : "changes"}`}</Text>} current={sel === f.path} onClick={() => pick(f.path)} />;
          })}
        </VStack>
      ))}
    </VStack>
  );
}

/** Full-text search over every file's path and content, most matches first, with the first hit in context. */
function Search({ files, q, sel, pick }: { files: BrainFile[]; q: string; sel: string; pick: (p: string) => void }) {
  const hits = useMemo(() => {
    const needle = q.toLowerCase();
    return files
      .map((f) => {
        // Plain text for matching and previews: drop link targets and Markdown/table symbols.
        const text = f.content ? parse(f.content).body.replace(/\]\([^)]*\)/g, "]").replace(/[#*_`>|[\]]|-{3,}/g, " ").replace(/\s+/g, " ") : "";
        const lower = text.toLowerCase();
        const count = lower.split(needle).length - 1 + (f.path.toLowerCase().includes(needle) ? 1 : 0);
        const at = lower.indexOf(needle);
        const from = Math.max(0, at - 50);
        const snippet = at < 0 ? null : { pre: (from ? "…" : "") + text.slice(from, at), hit: text.slice(at, at + q.length), post: text.slice(at + q.length, at + q.length + 70) + "…" };
        return { f, count, snippet };
      })
      .filter((h) => h.count)
      .sort((a, b) => b.count - a.count);
  }, [files, q]);
  if (!hits.length) return <Empty text={`Nothing mentions “${q}”.`} />;
  return (
    <VStack gap={0.5}>
      <Text type="supporting">{`${hits.length} ${hits.length === 1 ? "file" : "files"}`}</Text>
      {hits.slice(0, 60).map(({ f, count, snippet }) => (
        <Row
          key={f.path}
          icon={FileText}
          current={sel === f.path}
          onClick={() => pick(f.path)}
          end={<Text type="supporting">{String(count)}</Text>}
          label={
            <VStack gap={0.5}>
              <Text className="mono" maxLines={1}>{f.path}</Text>
              {snippet && (
                <Text type="supporting">
                  {snippet.pre.replace(/\s+/g, " ")}
                  <mark>{snippet.hit}</mark>
                  {snippet.post.replace(/\s+/g, " ")}
                </Text>
              )}
            </VStack>
          }
        />
      ))}
    </VStack>
  );
}

type Node = { name: string; path: string; kids: Map<string, Node>; file?: BrainFile };

/** The folder as Claude sees it. Native <details> handles open/close. */
function Tree({ files, sel, pick }: { files: BrainFile[]; sel: string; pick: (p: string) => void }) {
  const root = useMemo(() => {
    const r: Node = { name: "", path: "", kids: new Map() };
    for (const f of files) {
      let n = r;
      f.path.split("/").forEach((seg, i, all) => {
        const p = all.slice(0, i + 1).join("/");
        if (!n.kids.has(seg)) n.kids.set(seg, { name: seg, path: p, kids: new Map() });
        n = n.kids.get(seg)!;
      });
      n.file = f;
    }
    return r;
  }, [files]);
  const render = (n: Node, depth: number): ReactNode => {
    const kids = [...n.kids.values()].sort((a, b) => Number(!!a.file) - Number(!!b.file) || a.name.localeCompare(b.name));
    return kids.map((k) =>
      k.file ? (
        <Row key={k.path} icon={/\.md$/i.test(k.name) ? FileText : ImageIcon} label={<Text>{k.name.replace(/\.md$/i, "")}</Text>} current={sel === k.path} onClick={() => pick(k.path)} />
      ) : (
        <details key={k.path} open={depth === 0 && sel.startsWith(`${k.path}/`)} className="brain-dir">
          <HStack as="summary" className="brain-row" gap={1.5} vAlign="center">
            <PhIcon icon={Folder} size="xsm" color="secondary" />
            <StackItem size="fill">
              <Text>{k.name}</Text>
            </StackItem>
            <Text type="supporting">{String(files.filter((f) => f.path.startsWith(`${k.path}/`)).length)}</Text>
          </HStack>
          <VStack className="brain-indent">{render(k, depth + 1)}</VStack>
        </details>
      )
    );
  };
  return <VStack>{render(root, 0)}</VStack>;
}

function Viewer({ file, path, go }: { file?: BrainFile; path: string; go: (p: string) => void }) {
  if (!file) return <Empty text={`${path} isn't in the Brain.`} />;
  const { meta, body } = file.content ? parse(file.content) : { meta: {}, body: "" };
  const chips = Object.entries(meta).filter(([k, v]) => k !== "id" && k !== "generated" && (typeof v !== "string" || v.length < 40));
  return (
    <VStack as="article" gap={3}>
      <VStack gap={1.5}>
        <Text type="supporting" className="mono">{path}</Text>
        <Text type="supporting">{`Written ${ago(file.modified).toLowerCase()} · ${when(file.modified)} · ${kb(file.bytes)}`}</Text>
        {!!chips.length && (
          <HStack gap={1.5} wrap="wrap">
            {chips.map(([k, v]) => (
              <Badge key={k} label={`${k}: ${Array.isArray(v) ? v.join(", ") : typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v) ? formatDateDMY(v.slice(0, 10)) : String(v)}`} />
            ))}
          </HStack>
        )}
      </VStack>
      {file.content == null ? (
        <Empty text="This file stays on your PC (only Markdown is copied to the dashboard)." />
      ) : (
        <section className="prose">
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={{
              a: ({ href = "", children }) =>
                /^[a-z]+:/i.test(href) ? (
                  <a href={href} target="_blank" rel="noreferrer">
                    {children}
                  </a>
                ) : (
                  <a href="#" onClick={(e) => (e.preventDefault(), go(resolve(path, href)))}>
                    {children}
                  </a>
                ),
            }}
          >
            {body}
          </ReactMarkdown>
        </section>
      )}
    </VStack>
  );
}
