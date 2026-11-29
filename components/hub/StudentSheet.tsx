"use client";

/** Add a student, or edit one: the fields payments and groups depend on. */
import { useState, type FormEvent } from "react";
import { useLive } from "@/lib/hub/live";
import { PRICE } from "@/lib/hub/metrics";
import { today } from "@/lib/hub/util";
import { toast } from "@/lib/hub/fx";
import { authFetch } from "@/lib/firebase/authFetch";
import type { Student } from "@/lib/types";
import { Select, Sheet } from "./ui";

type Props = { onClose: () => void; student?: Student; group?: string };

export default function StudentSheet({ open, ...props }: Props & { open: boolean }) {
  const label = props.student ? "Edit student" : "New student";
  return (
    <Sheet open={open} onClose={props.onClose} label={label}>
      <h2 className="title">{label}</h2>
      <StudentForm {...props} />
    </Sheet>
  );
}

/** Mounted only while the sheet is open, so every opening starts from fresh values. */
function StudentForm({ onClose, student, group }: Props) {
  const live = useLive();
  const [classGroup, setClassGroup] = useState(student?.classGroup ?? group ?? "");
  const [busy, setBusy] = useState(false);

  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const name = String(f.get("name")).trim();
    if (!name) return;
    const body = {
      name,
      classGroup,
      parentEmail: String(f.get("parentEmail")),
      tuition: String(f.get("tuition")),
      nextPayment: String(f.get("nextPayment")),
      ...(f.get("trial") ? { plan: "Initial Demo" } : {}),
    };
    setBusy(true);
    const r = await authFetch(student ? `/api/students/${student.id}` : "/api/students", { method: student ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    setBusy(false);
    if (!r?.ok) return toast(r?.status === 401 ? "Sign in to save students" : "That didn’t save. Try again.");
    toast(student ? `Saved ${name}` : `Added ${name}`);
    onClose();
  };

  return (
    <form className="col" style={{ gap: 12 }} onSubmit={save}>
      <label className="field">
        <span>Student name</span>
        <input className="input" name="name" required autoFocus autoComplete="off" defaultValue={student?.name} />
      </label>
      <label className="field">
        <span>Parent email (the one they pay with)</span>
        <input className="input" name="parentEmail" type="email" autoComplete="off" defaultValue={student?.parentEmail} />
      </label>
      <div className="field">
        <span>Group</span>
        <Select className="select" aria-label="Group" value={classGroup} onChange={(e) => setClassGroup(e.target.value)}>
          <option value="">No group</option>
          {live.groups.map((g) => (
            <option key={g.id} value={g.name}>
              {g.name}
            </option>
          ))}
        </Select>
      </div>
      <div className="row">
        <label className="field grow">
          <span>Monthly price (USD)</span>
          <input className="input" name="tuition" type="number" min={0} step="any" defaultValue={student ? student.tuition : PRICE} />
        </label>
        <label className="field grow">
          <span>Next payment due</span>
          <input className="input" name="nextPayment" type="date" defaultValue={student ? student.nextPayment : today()} />
        </label>
      </div>
      {!student && (
        <label className="row callout">
          <input type="checkbox" name="trial" /> Free trial, not paying yet
        </label>
      )}
      <button className="btn btn-primary" disabled={busy}>
        {student ? "Save" : "Add student"}
      </button>
    </form>
  );
}
