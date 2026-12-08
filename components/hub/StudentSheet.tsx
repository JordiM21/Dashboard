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
import { Avatar, Select, Sheet, DateField } from "./ui";
import { VStack, HStack, StackItem } from "@astryxdesign/core/Layout";
import { Text } from "@astryxdesign/core/Text";
import { Grid } from "@astryxdesign/core/Grid";
import { Button } from "@astryxdesign/core/Button";
import { TextInput } from "@astryxdesign/core/TextInput";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { FileInput } from "@astryxdesign/core/FileInput";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";

type Props = { onClose: () => void; student?: Student; group?: string };

export default function StudentSheet({ open, ...props }: Props & { open: boolean }) {
  const label = props.student ? "Edit student" : "New student";
  return (
    <Sheet open={open} onClose={props.onClose} label={label}>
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
  const [name, setName] = useState(student?.name ?? "");
  const [parentEmail, setParentEmail] = useState(student?.parentEmail ?? "");
  const [tuition, setTuition] = useState<number | null>(student ? Number(student.tuition) : PRICE);
  const [nextPayment, setNextPayment] = useState<string | null>(student ? (student.nextPayment ?? null) : today());
  const [trial, setTrial] = useState(false);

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
    const nm = name.trim();
    if (!nm) return;
    const body = {
      name: nm,
      classGroup,
      parentEmail,
      tuition: String(tuition ?? ""),
      nextPayment: nextPayment ?? "",
      ...(trial ? { plan: "Initial Demo" } : {}),
    };
    setBusy(true);
    const r = await authFetch(student ? `/api/students/${student.id}` : "/api/students", { method: student ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    if (!r?.ok) {
      setBusy(false);
      return toast(r?.status === 401 ? "Sign in to save students" : "That didn’t save. Try again.");
    }
    // The student is saved by now, so a failed photo still closes the sheet: saving again would add them twice.
    const photoOk = !photo || (await uploadPhoto((await r.json()).id, photo).catch(() => false));
    toast(!photoOk ? `Saved ${nm}, but the photo didn’t upload. Try it from Edit.` : student ? `Saved ${nm}` : `Added ${nm}`);
    onClose();
  };

  return (
    <form onSubmit={save}>
      <VStack gap={3}>
        <HStack gap={3} vAlign="center">
          <Avatar name={student?.name ?? "+"} src={preview} size="lg" />
          <StackItem size="fill">
            <FileInput label="Photo" description="Choose a file, or paste with Ctrl+V" accept="image/*" value={photo} onChange={(f) => setPhoto(Array.isArray(f) ? (f[0] ?? null) : f)} />
          </StackItem>
        </HStack>
        <TextInput label="Student name" width="100%" isRequired hasAutoFocus value={name} onChange={setName} />
        <TextInput label="Parent email (the one they pay with)" type="email" width="100%" value={parentEmail} onChange={setParentEmail} />
        <VStack gap={1}>
          <Text type="label">Group</Text>
          <Select aria-label="Group" value={classGroup} onChange={(e) => setClassGroup(e.target.value)}>
            <option value="">No group</option>
            {live.groups.map((g) => (
              <option key={g.id} value={g.name}>
                {g.name}
              </option>
            ))}
          </Select>
        </VStack>
        <Grid columns={{ minWidth: 200, max: 2, repeat: "fit" }} gap={3}>
          <NumberInput label="Monthly price (USD)" width="100%" min={0} value={tuition} onChange={setTuition} />
          <VStack gap={1}>
            <Text type="label">Next payment due</Text>
            <DateField label="Next payment due" value={nextPayment} onChange={setNextPayment} />
          </VStack>
        </Grid>
        {!student && <CheckboxInput label="Free trial, not paying yet" value={trial} onChange={setTrial} />}
        <Button type="submit" variant="primary" label={student ? "Save" : "Add student"} isDisabled={busy} />
      </VStack>
    </form>
  );
}
