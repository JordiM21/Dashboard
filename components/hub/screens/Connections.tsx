"use client";

/**
 * Connections: the integrations hub (Kommo / website form / tuition → Telegram), folded in from the
 * standalone letjunior-hub app. Records live in Upstash Redis, not Firestore; the API is /api/connections.
 */
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Plus, Copy, ArrowsClockwise, ArrowLeft } from "@phosphor-icons/react";
import { authFetch } from "@/lib/firebase/authFetch";
import { useLive } from "@/lib/hub/live";
import { formatDateDMY } from "@/lib/hub/util";
import { ago } from "@/lib/connections/ago";
import { render, SAMPLE } from "@/lib/connections/template";
import type { Field } from "@/lib/connections/flows/types";
import type { RunLog } from "@/lib/connections/types";
import { toast } from "@/lib/hub/fx";
import { Toolbar, useShell } from "../Shell";
import { Select, Empty, Fade, Segmented, Sheet } from "../ui";
import { VStack, HStack, StackItem } from "@astryxdesign/core/Layout";
import { Heading, Text } from "@astryxdesign/core/Text";
import { Card } from "@astryxdesign/core/Card";
import { ClickableCard } from "@astryxdesign/core/ClickableCard";
import { Grid } from "@astryxdesign/core/Grid";
import { Button } from "@astryxdesign/core/Button";
import { Badge } from "@astryxdesign/core/Badge";
import { Icon } from "@astryxdesign/core/Icon";
import { List, ListItem } from "@astryxdesign/core/List";
import { Skeleton } from "@astryxdesign/core/Skeleton";
import { Switch } from "@astryxdesign/core/Switch";
import { TextInput } from "@astryxdesign/core/TextInput";
import { TextArea } from "@astryxdesign/core/TextArea";

type FlowMeta = { type: string; label: string; description: string; needs: string[]; steps: string[]; fields: Field[]; defaults: Record<string, unknown>; actions: { job: string; label: string }[] };
type Conn = { id: string; name: string; type: string; enabled: boolean; config: Record<string, unknown>; secrets: Record<string, string>; last: RunLog | null };
type Detail = Conn & { inboundUrl: string; logs: RunLog[] };

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await authFetch(path, init);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.issues?.map((i: { path: string[]; message: string }) => `${i.path.join(".")}: ${i.message}`).join(" · ") || j.error || j.message || `Request failed (${r.status})`);
  return j as T;
}

const when = (iso: string) => `${formatDateDMY(iso)} ${iso.slice(11, 16)}`;

export default function Connections() {
  const live = useLive();
  const { mobile } = useShell();
  const [tab, setTab] = useState<"connections" | "activity">("connections");
  const [data, setData] = useState<{ integrations: Conn[]; flows: FlowMeta[] } | null>(null);
  const [err, setErr] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const load = useCallback(() => {
    api<{ integrations: Conn[]; flows: FlowMeta[] }>("/api/connections").then((d) => (setData(d), setErr("")), (e: Error) => setErr(e.message));
  }, []);
  useEffect(() => {
    if (live.mode !== "demo") load();
  }, [live.mode, load]);

  const flip = async (c: Conn) => {
    setData((d) => d && { ...d, integrations: d.integrations.map((x) => (x.id === c.id ? { ...x, enabled: !c.enabled } : x)) });
    await api(`/api/connections/${c.id}`, { method: "PATCH", body: JSON.stringify({ enabled: !c.enabled }) }).catch((e: Error) => toast(e.message, { tone: "danger" }));
    load();
  };

  return (
    <>
      <Toolbar areas={false} title="Connections">
        <Segmented label="View" size="sm" value={tab} onChange={setTab} options={[{ value: "connections", label: "Connections" }, { value: "activity", label: "Activity" }]} />
        {live.mode !== "demo" && <Button icon={<Plus />} label="Integration" onClick={() => setAdding(true)} />}
      </Toolbar>
      <Fade k={tab}>
        <VStack gap={mobile ? 4 : 6} padding={mobile ? 4 : 8} maxWidth={1280}>
          {live.mode === "demo" ? (
            <Empty text="Sign in to see and manage your connections." />
          ) : err ? (
            <Empty text={`Couldn't load connections: ${err}`} action="Retry" onAction={load} />
          ) : !data ? (
            <Grid columns={{ minWidth: 260, repeat: "fill" }} gap={4}>
              {[0, 1, 2].map((i) => <Skeleton key={i} height={132} />)}
            </Grid>
          ) : tab === "activity" ? (
            <Activity names={Object.fromEntries(data.integrations.map((i) => [i.id, i.name]))} />
          ) : (
            <>
              <Text color="secondary">Everything that talks to everything else, in one place.</Text>
              <Grid columns={{ minWidth: 260, repeat: "fill" }} gap={4}>
                {data.integrations.map((c) => {
                  const state = !c.enabled ? (["neutral", "Paused"] as const) : c.last?.status === "error" ? (["error", "Needs attention"] as const) : (["success", "Working"] as const);
                  return (
                    <ClickableCard key={c.id} label={c.name} padding={5} onClick={() => setOpen(c.id)}>
                      <VStack gap={2} minHeight={100}>
                        <HStack gap={2} vAlign="center">
                          <StackItem size="fill">
                            <Heading level={3} maxLines={1}>{c.name}</Heading>
                          </StackItem>
                          <HStack onClick={(e) => e.stopPropagation()}>
                            <Switch label={`${c.enabled ? "Pause" : "Resume"} ${c.name}`} isLabelHidden value={c.enabled} onChange={() => flip(c)} />
                          </HStack>
                        </HStack>
                        <Text color="secondary">{data.flows.find((f) => f.type === c.type)?.label ?? ""}</Text>
                        <StackItem size="fill">{null}</StackItem>
                        <HStack gap={2} vAlign="center">
                          <Badge variant={state[0]} label={state[1]} />
                          <StackItem size="fill">{null}</StackItem>
                          <Text type="supporting">{ago(c.last?.at)}</Text>
                        </HStack>
                      </VStack>
                    </ClickableCard>
                  );
                })}
                <ClickableCard label="Add integration" variant="transparent" className="add-card" onClick={() => setAdding(true)}>
                  <VStack gap={1} hAlign="center" vAlign="center" minHeight={100}>
                    <Icon icon={Plus} color="secondary" />
                    <Text color="secondary">Add integration</Text>
                  </VStack>
                </ClickableCard>
              </Grid>
            </>
          )}
        </VStack>
      </Fade>

      {data && <DetailSheet id={open} flows={data.flows} onClose={() => setOpen(null)} onChanged={load} />}
      {data && (
        <NewSheet
          open={adding}
          flows={data.flows}
          onClose={() => setAdding(false)}
          onCreated={(id) => {
            setAdding(false);
            load();
            setOpen(id);
          }}
        />
      )}
    </>
  );
}

const TONE: Record<string, "success" | "error" | "neutral"> = { sent: "success", error: "error", ignored: "neutral", duplicate: "neutral" };

function LogRows({ logs, names }: { logs: RunLog[]; names?: Record<string, string> }) {
  if (!logs.length) return <Text color="secondary">Nothing yet.</Text>;
  return (
    <List aria-label="Runs" hasDividers>
      {logs.map((l) => (
        <ListItem
          key={l.id}
          itemKey={l.id}
          startContent={<Badge variant={TONE[l.status] ?? "neutral"} label={l.status} />}
          label={names ? names[l.integrationId] ?? "Deleted integration" : `${l.leadId ? `Lead ${l.leadId}${l.detail ? " · " : ""}` : ""}${l.detail ?? ""}`}
          description={names ? `${l.leadId ? `Lead ${l.leadId}${l.detail ? " · " : ""}` : ""}${l.detail ?? ""}` : undefined}
          endContent={<Text type="supporting">{`${ago(l.at)} · ${when(l.at)}`}</Text>}
        />
      ))}
    </List>
  );
}

function Activity({ names }: { names: Record<string, string> }) {
  const [status, setStatus] = useState<"" | "sent" | "ignored" | "duplicate" | "error">("");
  const [logs, setLogs] = useState<RunLog[] | null>(null);
  useEffect(() => {
    setLogs(null);
    api<RunLog[]>(`/api/connections/logs${status ? `?status=${status}` : ""}`).then(setLogs, (e: Error) => (toast(e.message, { tone: "danger" }), setLogs([])));
  }, [status]);
  return (
    <>
      <HStack gap={2} vAlign="center" wrap="wrap">
        <Segmented label="Status" size="sm" value={status} onChange={setStatus} options={[{ value: "", label: "All" }, { value: "sent", label: "Sent" }, { value: "ignored", label: "Ignored" }, { value: "duplicate", label: "Duplicate" }, { value: "error", label: "Error" }]} />
        <StackItem size="fill">{null}</StackItem>
        {logs && <Text type="supporting">{`${logs.length} runs`}</Text>}
      </HStack>
      <Card padding={2}>{logs ? <LogRows logs={logs} names={names} /> : <Skeleton height={160} />}</Card>
    </>
  );
}

/** A collapsible tinted box: setup steps, the inbound address. */
function Fold({ title, open, children }: { title: string; open?: boolean; children: ReactNode }) {
  return (
    <Card variant="muted" padding={4}>
      <details open={open}>
        <summary className="fold-summary">
          <Text weight="medium">{title}</Text>
        </summary>
        <VStack gap={2} className="fold-body">
          {children}
        </VStack>
      </details>
    </Card>
  );
}

function DetailSheet({ id, flows, onClose, onChanged }: { id: string | null; flows: FlowMeta[]; onClose: () => void; onChanged: () => void }) {
  const [d, setD] = useState<Detail | null>(null);
  const load = useCallback(() => {
    if (id) api<Detail>(`/api/connections/${id}`).then(setD, (e: Error) => toast(e.message, { tone: "danger" }));
  }, [id]);
  useEffect(() => {
    setD(null);
    load();
  }, [load]);
  const flow = d && flows.find((f) => f.type === d.type);
  const refresh = () => (load(), onChanged());

  return (
    <Sheet open={!!id} onClose={onClose} wide label={d?.name ?? "Integration"}>
      {!d || !flow ? (
        <Skeleton height={240} />
      ) : (
        <VStack gap={4}>
          <HStack gap={2} vAlign="center">
            <StackItem size="fill">
              <Heading level={2}>{d.name}</Heading>
            </StackItem>
            <Switch label={d.enabled ? "Pause" : "Resume"} isLabelHidden value={d.enabled} onChange={() => api(`/api/connections/${d.id}`, { method: "PATCH", body: JSON.stringify({ enabled: !d.enabled }) }).then(refresh, (e: Error) => toast(e.message, { tone: "danger" }))} />
          </HStack>
          <Text color="secondary">{flow.description}</Text>
          <Fold title="How to set it up">
            <Steps flow={flow} />
          </Fold>
          <ConnectionForm key={d.id} flow={flow} existing={d} onSaved={refresh} />
          <Text type="label" color="secondary">Recent activity</Text>
          <LogRows logs={d.logs} />
        </VStack>
      )}
    </Sheet>
  );
}

function NewSheet({ open, flows, onClose, onCreated }: { open: boolean; flows: FlowMeta[]; onClose: () => void; onCreated: (id: string) => void }) {
  const [type, setType] = useState("");
  useEffect(() => {
    if (open) setType(flows.length === 1 ? flows[0].type : "");
  }, [open, flows]);
  const flow = flows.find((f) => f.type === type);
  return (
    <Sheet open={open} onClose={onClose} wide label="Add integration">
      <VStack gap={4}>
        <Heading level={2}>Add integration</Heading>
        {!flow ? (
          <>
            <Text color="secondary">Pick what should happen. Each one gives you a private address that the other app sends its data to, and you get a Telegram message.</Text>
            <Grid columns={{ minWidth: 220, repeat: "fill" }} gap={3}>
              {flows.map((f) => (
                <ClickableCard key={f.type} label={f.label} variant="muted" padding={4} onClick={() => setType(f.type)}>
                  <VStack gap={1.5}>
                    <Heading level={3}>{f.label}</Heading>
                    <Text type="supporting">{f.description}</Text>
                    <Text size="sm" weight="medium">You’ll need</Text>
                    <ul className="plain-list">
                      {f.needs.map((n) => (
                        <li key={n}>
                          <Text type="supporting">{n}</Text>
                        </li>
                      ))}
                    </ul>
                  </VStack>
                </ClickableCard>
              ))}
            </Grid>
            <Card variant="muted" padding={4}>
              <VStack gap={1.5}>
                <Heading level={3}>Something else?</Heading>
                <Text type="supporting">
                  If the other app can send a webhook (look for “Webhooks”, “Notifications” or “Send to URL” in its settings), use <b>Any app → Telegram</b>: it works with Zapier, Make, Stripe, Calendly, Tally, Typeform and most tools.
                  If you need the hub to read from or write to another app (for example, create a Google Calendar event or reply on WhatsApp), that’s a new preset: ask Claude in this project to “add a connection flow for &lt;app&gt;”. It’s one file in lib/connections/flows and appears here automatically.
                </Text>
              </VStack>
            </Card>
          </>
        ) : (
          <>
            <HStack>
              <Button size="sm" variant="ghost" icon={<ArrowLeft />} label="All types" onClick={() => setType("")} />
            </HStack>
            <Text color="secondary">{`${flow.label}. ${flow.description}`}</Text>
            <Card variant="muted" padding={4}>
              <VStack gap={2}>
                <Text weight="medium">How to set it up</Text>
                <Steps flow={flow} />
              </VStack>
            </Card>
            <ConnectionForm key={flow.type} flow={flow} onCreated={onCreated} />
          </>
        )}
      </VStack>
    </Sheet>
  );
}

function Steps({ flow }: { flow: FlowMeta }) {
  return (
    <ol className="steps-list">
      {flow.steps.map((s) => (
        <li key={s}>
          <Text color="secondary">{s}</Text>
        </li>
      ))}
    </ol>
  );
}

const toText = (v: unknown) => (Array.isArray(v) ? v.join(", ") : String(v ?? ""));

/** One input per flow field — no per-integration UI code (the flow's `fields` drive it). */
function ConnectionForm({ flow, existing, onSaved, onCreated }: { flow: FlowMeta; existing?: Detail; onSaved?: () => void; onCreated?: (id: string) => void }) {
  const { fields } = flow;
  const [name, setName] = useState(existing?.name ?? flow.label);
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(fields.filter((f) => f.kind === "config").map((f) => [f.key, toText(existing?.config[f.key] ?? flow.defaults[f.key])])));
  const [secrets, setSecrets] = useState<Record<string, string>>({});
  const [stages, setStages] = useState<{ id: string; label: string }[]>([]);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(fn: () => Promise<{ ok: boolean; text: string }>) {
    setBusy(true);
    setMsg(null);
    try {
      setMsg(await fn());
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Something went wrong. Try again." });
    }
    setBusy(false);
  }

  const save = (extra: object = {}) =>
    run(async () => {
      const body = {
        type: flow.type,
        name,
        secrets,
        config: Object.fromEntries(fields.filter((f) => f.kind === "config").map((f) => [f.key, f.list ? values[f.key].split(",").map((s) => s.trim()).filter(Boolean) : values[f.key]])),
        ...extra,
      };
      const j = await api<{ id: string; warning?: string }>(existing ? `/api/connections/${existing.id}` : "/api/connections", { method: existing ? "PATCH" : "POST", body: JSON.stringify(body) });
      setSecrets({});
      if (!existing) onCreated?.(j.id);
      else onSaved?.();
      return { ok: !j.warning, text: j.warning ?? "Saved" };
    });

  const test = (b: { alert?: boolean; job?: string }) =>
    run(async () => {
      const j = await api<{ ok: boolean; message: string }>(`/api/connections/${existing!.id}/test`, { method: "POST", body: JSON.stringify(b) });
      onSaved?.();
      return { ok: j.ok, text: j.message };
    });

  const detect = () =>
    run(async () => {
      const j = await api<{ stages: { id: string; label: string }[] }>("/api/connections/kommo-stages", {
        method: "POST",
        body: JSON.stringify({ integrationId: existing?.id, kommoSubdomain: values.kommoSubdomain, kommoToken: secrets.kommoToken }),
      });
      setStages(j.stages);
      return { ok: true, text: `Found ${j.stages.length} stages. Pick Human Handoff.` };
    });

  const set = (k: string, v: string) => setValues({ ...values, [k]: v });

  return (
    <VStack
      as="form"
      gap={4}
      onSubmit={(e: React.FormEvent) => {
        e.preventDefault();
        save();
      }}
    >
      <TextInput label="Name" width="100%" value={name} onChange={setName} isRequired />

      {fields.map((f) => (
        <VStack key={f.key} gap={1.5}>
          {f.kind === "secret" ? (
            <TextInput label={f.label} description={f.hint} width="100%" type="password" autoComplete="off" value={secrets[f.key] ?? ""} onChange={(v) => setSecrets({ ...secrets, [f.key]: v })} placeholder={existing?.secrets[f.key] ? `${existing.secrets[f.key]} (leave blank to keep)` : ""} />
          ) : f.multiline ? (
            <>
              <TextArea label={f.label} description={f.hint} rows={6} width="100%" value={values[f.key]} onChange={(v) => set(f.key, v)} />
              <Text type="supporting">Preview</Text>
              <Card variant="muted" padding={3}>
                <pre className="mono preview-pre">{render(values[f.key], SAMPLE)}</pre>
              </Card>
            </>
          ) : f.detect && stages.length ? (
            <VStack gap={1}>
              <Text size="sm" weight="medium">{f.label}</Text>
              <Select aria-label={f.label} value={values[f.key]} onChange={(e) => set(f.key, e.target.value)}>
                <option value="">Choose a stage…</option>
                {stages.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </Select>
              <Text type="supporting">{f.hint}</Text>
            </VStack>
          ) : (
            <TextInput label={f.label} description={f.hint} width="100%" value={values[f.key]} onChange={(v) => set(f.key, v)} />
          )}
          {f.detect && (
            <HStack>
              <Button size="sm" variant="secondary" label="Detect stages" isDisabled={busy} onClick={detect} />
            </HStack>
          )}
        </VStack>
      ))}

      <HStack gap={2} wrap="wrap">
        <Button type="submit" variant="primary" label={existing ? "Save changes" : "Create integration"} isDisabled={busy} />
        {existing && (
          <>
            <Button variant="secondary" label="Test connection" isDisabled={busy} onClick={() => test({ alert: false })} />
            <Button variant="secondary" label="Send a test alert" isDisabled={busy} onClick={() => test({ alert: true })} />
            {flow.actions.map((a) => (
              <Button key={a.job} variant="secondary" label={a.label} isDisabled={busy} onClick={() => test({ job: a.job })} />
            ))}
          </>
        )}
      </HStack>
      {msg && (
        <HStack role="status">
          <Badge variant={msg.ok ? "success" : "error"} label={msg.text} />
        </HStack>
      )}

      {existing && (
        <Fold title="Inbound address" open={!existing.logs.length}>
          <Text type="supporting">Paste this address into the app that sends the data (see “How to set it up” above). Treat it like a password: anyone with it can send you messages.</Text>
          <TextInput label="Inbound address" isLabelHidden width="100%" isReadOnly value={existing.inboundUrl} onChange={() => {}} onFocus={(e) => (e.currentTarget as HTMLInputElement).select()} />
          <HStack gap={2}>
            <Button size="sm" variant="secondary" icon={<Copy />} label="Copy" onClick={() => navigator.clipboard.writeText(existing.inboundUrl).then(() => toast("Address copied"))} />
            <Button size="sm" variant="destructive" icon={<ArrowsClockwise />} label="Regenerate" isDisabled={busy} onClick={() => confirm("The old address stops working. Continue?") && save({ regenerateSecret: true })} />
          </HStack>
        </Fold>
      )}
    </VStack>
  );
}
