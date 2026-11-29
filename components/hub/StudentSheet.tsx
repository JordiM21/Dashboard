"use client";

/** Add a student, or edit one: the fields payments and groups depend on. */
import { useEffect, useState, type FormEvent } from "react";
import { resizeImageFile } from "@/lib/imageResize";
import { useLive } from "@/lib/hub/live";
import { PRICE } from "@/lib/hub/metrics";
import { today } from "@/lib/hub/util";
import { toast } from "@/lib/hub/fx";
import { authFetch } from "@/lib/firebase/authFetch";
import type { Student } from "@/lib/types";
import { Avatar, Select, Sheet } from "./ui";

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
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState(student?.photoUrl);

  useEffect(() => {
    if (!photo) return;
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  // On window, so Ctrl+V works wherever the focus is. Pasting text is untouched.
  useEffect(() => {
    const paste = (e: ClipboardEvent) => {
      const image = Array.from(e.clipboardData?.files ?? []).find((x) => x.type.startsWith("image/"));
      if (!image) return;
      e.preventDefault();
      setPhoto(image);
    };
    window.addEventListener("paste", paste);
    return () => window.removeEventListener("paste", paste);
  }, []);

  const uploadPhoto = async (id: string, file: File) => {
    const data = new FormData();
    data.set("file", await resizeImageFile(file));
    return (await authFetch(`/api/students/${id}/photo`, { method: "POST", body: data })).ok;
  };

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
    if (!r?.ok) {
      setBusy(false);
      return toast(r?.status === 401 ? "Sign in to save students" : "That didn’t save. Try again.");
    }
    // The student is saved by now, so a failed photo still closes the sheet: saving again would add them twice.
    const photoOk = !photo || (await uploadPhoto((await r.json()).id, photo).catch(() => false));
    toast(!photoOk ? `Saved ${name}, but the photo didn’t upload. Try it from Edit.` : student ? `Saved ${name}` : `Added ${name}`);
    onClose();
  };

  return (
    <form className="col" style={{ gap: 12 }} onSubmit={save}>
      <div className="row" style={{ gap: 12 }}>
        <Avatar name={student?.name ?? "+"} src={preview} size="lg" />
        <label className="field grow">
          <span>Photo: choose a file, or paste with Ctrl+V</span>
          <input type="file" accept="image/*" className="callout" onChange={(e) => e.target.files?.[0] && setPhoto(e.target.files[0])} />
        </label>
      </div>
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
