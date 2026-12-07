"use client";

/** Finance (§5.6, §6): the KPI row is the focal point; ledger as list + detail; business by default. */
import { useMemo, useState, type ComponentProps, type ReactNode } from "react";
import { CaretDown, Plus, X, ArrowDownLeft, ArrowUpRight, CheckSquare } from "@phosphor-icons/react";
import { useHub } from "@/lib/hub/store";
import { useLive } from "@/lib/hub/live";
import * as A from "@/lib/hub/actions";
import { adSpend, costPerStudent, ledger, monthNet, mrr, newPaying, receivables, type LedgerRow } from "@/lib/hub/metrics";
import { formatDateDMY, money, monthKey, monthName, prevMonth, today } from "@/lib/hub/util";
import { authFetch } from "@/lib/firebase/authFetch";
import { toast } from "@/lib/hub/fx";
import { Toolbar, useShell } from "../Shell";
import { PillBars } from "./Goals";
import { Select, Fade, Money, useDropdown } from "../ui";
import { VStack, HStack, StackItem } from "@astryxdesign/core/Layout";
import { Heading, Text } from "@astryxdesign/core/Text";
import { Card } from "@astryxdesign/core/Card";
import { Grid } from "@astryxdesign/core/Grid";
import { Button } from "@astryxdesign/core/Button";
import { Badge } from "@astryxdesign/core/Badge";
import { Icon } from "@astryxdesign/core/Icon";
import { Link } from "@astryxdesign/core/Link";
import { InfoTip } from "@astryxdesign/core/InfoTip";
import { List, ListItem } from "@astryxdesign/core/List";
import { Table } from "@astryxdesign/core/Table";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { MetadataList, MetadataListItem } from "@astryxdesign/core/MetadataList";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { TextInput } from "@astryxdesign/core/TextInput";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { DateInput } from "@astryxdesign/core/DateInput";
import { Switch } from "@astryxdesign/core/Switch";

export default function Finance() {
  const s = useHub();
  const live = useLive();
  const { inspect, mobile } = useShell();
  const drop = useDropdown();
  const scope = "business"; // Personal/Combined hidden until a personal account is wired in
  const all = useMemo(() => ledger(live, s), [live, s]);
  const cur = monthKey();
  const [month, setMonth] = useState<string>("");
  const [type, setType] = useState<"all" | "in" | "out">("all");
  const [student, setStudent] = useState("");
  const [sel, setSel] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const m = mrr(live, s);
  const net = monthNet(all, cur, scope);
  const prevNet = monthNet(all, prevMonth(cur), scope);
  const rec = receivables(live, s);
  const recSum = rec.reduce((a, r) => a + r.amount, 0);
  const cps = costPerStudent(live, s);
  const spend = adSpend(live, s, cur);
  const months = Array.from({ length: 6 }, (_, i) => prevMonth(cur, 5 - i));

  const rows = all.filter((r) => r.scope === scope &&(!month || r.date.startsWith(month)) && (type === "all" || (type === "in" ? r.amount > 0 : r.amount < 0)) && (!student || r.studentId === student));
  const selected = rows.find((r) => r.id === sel) ?? rows[0];
  const activeFilters = (month ? 1 : 0) + (type !== "all" ? 1 : 0) + (student ? 1 : 0);

  const cats = useMemo(() => {
    const out = new Map<string, { now: number; last: number }>();
    for (const r of all) {
      if (r.amount >= 0 || r.scope !== scope) continue;
      const k = r.date.startsWith(cur) ? "now" : r.date.startsWith(prevMonth(cur)) ? "last" : null;
      if (!k) continue;
      const c = out.get(r.category) ?? { now: 0, last: 0 };
      c[k] += -r.amount;
      out.set(r.category, c);
    }
    return [...out.entries()].sort((a, b) => b[1].now - a[1].now);
  }, [all, scope, cur]);

  const delta = (a: number, b: number) => (b ? { value: `${a >= b ? "+" : "−"}${Math.abs(Math.round(((a - b) / Math.abs(b)) * 100))}%`, up: a >= b } : null);

  const clear = () => (setMonth(""), setType("all"), setStudent(""));
  const catRows = cats.slice(0, 8).map(([c, v]) => ({ id: c, category: c, now: v.now, last: v.last }));

  return (
    <>
      <Toolbar areas={false} title="Finance">
        <Button label="Expense" icon={<Plus />} onClick={() => setAdding(true)} />
      </Toolbar>
      <Fade>
        <VStack gap={mobile ? 4 : 6} padding={mobile ? 4 : 8} maxWidth={1280}>
          <Grid columns={{ minWidth: 180, max: 4, repeat: "fit" }} gap={4}>
            <Stat label="MRR" tooltip="Sum of active students' monthly price" value={<Money value={m} id="fin-mrr" />} foot={`$${money(1500 - m)} to the $1,500 goal`} />
            <Stat label={`Net · ${monthName(cur)}`} value={<Money value={net.net} id="fin-net" />} delta={delta(net.net, prevNet.net)} foot={`$${money(net.income)} in · $${money(net.expense)} out`} />
            <Stat label="Overdue receivables" value={<Money value={recSum} id="fin-rec" />} foot={`${rec.length} student${rec.length === 1 ? "" : "s"} to chase today`} tone={rec.length ? "warning" : undefined} />
            <Stat
              label="Cost per enrolled student"
              value={cps == null ? <Heading level={2} type="display-2" color="disabled">—</Heading> : <Money value={cps} id="fin-cps" />}
              foot={
                <HStack gap={1} vAlign="center">
                  <NumberInput label="Ad spend this month" isLabelHidden size="sm" width={110} units="$" value={Math.round(spend)} onChange={(v) => A.setAdSpend(cur, v)} />
                  <Text type="supporting">÷ {newPaying(live, s, cur).length} new</Text>
                </HStack>
              }
            />
          </Grid>

          <HStack gap={2} vAlign="center" wrap="wrap">
            <Button size="sm" variant={month ? "secondary" : "ghost"} label={`Month: ${month ? monthName(month) : "All"}`} endContent={<CaretDown />} onClick={(e) => drop(e, [{ label: "All months", onClick: () => setMonth("") }, ...[...months].reverse().map((mm) => ({ label: `${monthName(mm)} ${mm.slice(0, 4)}`, hint: month === mm ? "✓" : "", onClick: () => setMonth(mm) }))])} />
            <Button size="sm" variant={type !== "all" ? "secondary" : "ghost"} label={`Type: ${type === "all" ? "All" : type === "in" ? "Income" : "Expenses"}`} endContent={<CaretDown />} onClick={(e) => drop(e, [{ label: "All", onClick: () => setType("all") }, { label: "Income", onClick: () => setType("in") }, { label: "Expenses", onClick: () => setType("out") }])} />
            <Button size="sm" variant={student ? "secondary" : "ghost"} label={`Student: ${live.students.find((x) => x.id === student)?.name ?? "Any"}`} endContent={<CaretDown />} onClick={(e) => drop(e, [{ label: "Any student", onClick: () => setStudent("") }, ...live.students.map((x) => ({ label: x.name, onClick: () => setStudent(x.id) }))])} />
            {activeFilters > 0 && <Button size="sm" variant="ghost" icon={<X />} label={`Clear ${activeFilters}`} onClick={clear} />}
            <StackItem size="fill">{null}</StackItem>
            <Text type="supporting">{rows.length} entries</Text>
          </HStack>

          <Grid columns={{ minWidth: 340, max: 2, repeat: "fit" }} gap={4}>
            <Card padding={2}>
              <VStack isScrollable height={460}>
                {rows.length === 0 ? (
                  <EmptyState isCompact title="No entries match." actions={<Button size="sm" label="Clear filters" onClick={clear} />} />
                ) : (
                  <List density="compact" aria-label="Ledger">
                    {rows.slice(0, 200).map((r) => (
                      <ListItem
                        key={r.id}
                        itemKey={r.id}
                        isSelected={r.id === selected?.id}
                        onClick={() => (mobile ? inspect({ kind: "tx", id: r.id }) : setSel(r.id))}
                        startContent={<Icon icon={r.amount > 0 ? ArrowDownLeft : ArrowUpRight} color={r.amount > 0 ? "success" : "secondary"} size="sm" />}
                        label={r.description}
                        description={`${formatDateDMY(r.date)} · ${r.category}`}
                        endContent={<Text weight="semibold" hasTabularNumbers color={r.amount > 0 ? "accent" : "primary"}>{`${r.amount > 0 ? "+" : "−"}$${money(Math.abs(r.amount), 2)}`}</Text>}
                      />
                    ))}
                  </List>
                )}
              </VStack>
            </Card>
            {!mobile && <Card padding={6}>{selected ? <Detail r={selected} /> : <EmptyState isCompact title="Select an entry." />}</Card>}
          </Grid>

          <Grid columns={{ minWidth: 340, max: 2, repeat: "fit" }} gap={4}>
            <Card padding={5}>
              <VStack gap={2}>
                <HStack gap={2} vAlign="center">
                  <Heading level={3}>Receivables</Heading>
                  <Badge variant={rec.length ? "warning" : "neutral"} label={String(rec.length)} />
                </HStack>
                {rec.length === 0 ? (
                  <EmptyState isCompact title="Everyone is paid up." />
                ) : (
                  <List density="compact" hasDividers edge="outset">
                    {rec.map((r) => (
                      <ListItem
                        key={r.student.id}
                        label={<Link onClick={() => inspect({ kind: "student", id: r.student.id })}>{r.student.name}</Link>}
                        description={`$${r.amount}`}
                        endContent={
                          <HStack gap={2} vAlign="center">
                            <Badge variant={r.status === "late" ? "error" : "warning"} label={`${r.days}d overdue`} />
                            <Button size="sm" variant="ghost" icon={<CheckSquare />} label="Follow-up" onClick={() => A.addTask({ title: `Follow up with ${r.student.name}'s parent`, areaId: "let", priority: 1, due: today(), studentId: r.student.id, notes: `$${r.amount} · ${r.days} days overdue` })} />
                          </HStack>
                        }
                      />
                    ))}
                  </List>
                )}
              </VStack>
            </Card>
            <Card padding={5}>
              <VStack gap={2}>
                <Heading level={3}>Top expense categories</Heading>
                <Table
                  data={catRows}
                  idKey="id"
                  density="compact"
                  emptyState={<EmptyState isCompact title="No expenses this month or last." />}
                  columns={[
                    { key: "category", header: "Category" },
                    { key: "now", header: monthName(cur), align: "end", renderCell: (r) => <Text hasTabularNumbers>{`$${money(r.now, 2)}`}</Text> },
                    {
                      key: "last",
                      header: monthName(prevMonth(cur)),
                      align: "end",
                      renderCell: (r) => (
                        <HStack gap={1} hAlign="end" vAlign="center">
                          <Text color="secondary" hasTabularNumbers>{`$${money(r.last, 2)}`}</Text>
                          {r.last > 0 && r.now > r.last * 1.1 && <Badge variant="error" label="↑" />}
                        </HStack>
                      ),
                    },
                  ]}
                />
              </VStack>
            </Card>
          </Grid>

          <Card padding={5}>
            <VStack gap={3}>
              <HStack gap={2} vAlign="center">
                <Heading level={3}>Net by month</Heading>
                <Text type="supporting">last 6 months</Text>
              </HStack>
              <PillBars data={months.map((mm) => ({ label: monthName(mm), value: Math.max(0, monthNet(all, mm, scope).net) }))} fmt={(n) => `$${money(n)}`} />
            </VStack>
          </Card>
        </VStack>
      </Fade>
      <AddExpense open={adding} onClose={() => setAdding(false)} />
    </>
  );
}

export function Stat({ label, value, foot, delta, tooltip, tone }: { label: string; value: ReactNode; foot?: ReactNode; delta?: { value: string; up: boolean } | null; tooltip?: string; tone?: "warning" }) {
  return (
    <Card padding={5} variant={tone === "warning" ? "orange" : "default"}>
      <VStack gap={1.5}>
        <HStack gap={1} vAlign="center">
          <Text type="label" color="secondary">{label}</Text>
          {tooltip && <InfoTip content={tooltip} />}
        </HStack>
        <HStack gap={2} vAlign="center">
          {value}
          {delta && <Badge variant={delta.up ? "success" : "error"} label={delta.value} />}
        </HStack>
        {typeof foot === "string" ? <Text type="supporting">{foot}</Text> : foot}
      </VStack>
    </Card>
  );
}

function Detail({ r }: { r: LedgerRow }) {
  const live = useLive();
  const { inspect } = useShell();
  const st = live.students.find((x) => x.id === r.studentId);
  const t = r.raw;
  return (
    <VStack gap={4}>
      <Text type="label" color="secondary">{r.raw ? "Transaction" : "Expense"}</Text>
      <Money value={r.amount} digits={2} className="display-xl" />
      <MetadataList>
        <MetadataListItem label="Description">{r.description}</MetadataListItem>
        <MetadataListItem label="Date">{formatDateDMY(r.date)}</MetadataListItem>
        <MetadataListItem label="Category">{r.category}</MetadataListItem>
        <MetadataListItem label="Source">{r.source[0].toUpperCase() + r.source.slice(1)}</MetadataListItem>
        {t?.originalCurrency && <MetadataListItem label="Charged">{`${money(t.originalAmount ?? 0)} ${t.originalCurrency.toUpperCase()} · rate ${t.exchangeRate}`}</MetadataListItem>}
        {t && <MetadataListItem label="Payer">{t.payerEmail ?? "—"}</MetadataListItem>}
        {t && (
          <MetadataListItem label="Student">
            <HStack gap={2} vAlign="center">
              <StudentLink txId={t.id} studentId={t.studentId} />
              {st && <Button size="sm" variant="ghost" label="Open" onClick={() => inspect({ kind: "student", id: st.id })} />}
            </HStack>
          </MetadataListItem>
        )}
      </MetadataList>
      {t?.source === "stripe" && <Text type="supporting">Stripe entries are read-only and arrive through the webhook, which also advances the student’s due date and emails the parent.</Text>}
    </VStack>
  );
}

/** Links a payment to a student by hand; the API also moves that student's due date one month on a first link. */
export function StudentLink({ txId, studentId }: { txId: string; studentId?: string | null }) {
  const live = useLive();
  const [busy, setBusy] = useState(false);
  const set = async (id: string) => {
    setBusy(true);
    const r = await authFetch(`/api/finance/${txId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ studentId: id }) }).catch(() => null);
    setBusy(false);
    if (!r?.ok) toast("Couldn't link the student", { tone: "danger" });
  };
  return (
    <Select className="select" style={{ height: 30, width: "auto" }} value={studentId ?? ""} disabled={busy} onChange={(e) => set(e.target.value)} aria-label="Linked student">
      <option value="">Not linked</option>
      {[...live.students]
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((x) => (
          <option key={x.id} value={x.id}>
            {x.name}
          </option>
        ))}
    </Select>
  );
}

const CATEGORIES = ["Ads", "Software", "Materials", "Rent", "Food", "Transport", "Fun"];

function AddExpense({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [f, setF] = useState({ description: "", amount: 0, category: "Software", date: today(), scope: "business" as const, recurring: false });
  const submit = () => {
    if (!f.description || !f.amount) return;
    A.addExpense({ ...f, archivedAt: null });
    setF({ ...f, description: "", amount: 0 });
    onClose();
  };
  return (
    <Dialog isOpen={open} onOpenChange={(o) => !o && onClose()} purpose="form" width={520}>
      <DialogHeader title="Add expense" subtitle="Stripe income keeps flowing in automatically." onOpenChange={(o) => !o && onClose()} />
      <VStack as="form" gap={4} padding={5} onSubmit={(e) => (e.preventDefault(), submit())}>
        <TextInput label="Description" hasAutoFocus value={f.description} onChange={(v) => setF({ ...f, description: v })} isRequired />
        <Grid columns={{ minWidth: 140, max: 3, repeat: "fit" }} gap={3}>
          <NumberInput label="Amount" units="USD" step={0.01} value={f.amount || null} onChange={(v) => setF({ ...f, amount: v })} isRequired />
          <TextInput label="Category" value={f.category} onChange={(v) => setF({ ...f, category: v })} />
          <DateInput label="Date" value={f.date as ComponentProps<typeof DateInput>["value"]} format={(v) => formatDateDMY(v)} onChange={(v) => v && setF({ ...f, date: v })} />
        </Grid>
        <HStack gap={1} wrap="wrap">
          {CATEGORIES.map((c) => (
            <Button key={c} size="sm" variant={f.category === c ? "secondary" : "ghost"} label={c} onClick={() => setF({ ...f, category: c })} />
          ))}
        </HStack>
        <Switch label="Recurring monthly" description="The next entry is created on the 1st." value={f.recurring} onChange={(v) => setF({ ...f, recurring: v })} />
        <HStack gap={2} hAlign="end">
          <Button label="Cancel" variant="ghost" onClick={onClose} />
          <Button label="Add" variant="primary" type="submit" />
        </HStack>
      </VStack>
    </Dialog>
  );
}
