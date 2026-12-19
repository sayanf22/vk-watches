"use client";

/** Simple named lists: warehouses, categories, brands, payment modes. */
import { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { uid, useDB, writeDB, type DB } from "@/lib/admin/db";
import { Badge, Button, Card, CardHeader, ConfirmButton, Empty, Field, Input, Modal, PageHeader, Select, Toggle, toast } from "../ui";

/* ---------- warehouses ---------- */

export function WarehousesPage() {
  const db = useDB();
  const [edit, setEdit] = useState<{ id?: string; name: string; place: string } | null>(null);
  if (!db) return null;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Warehouses"
        description="All staff and accounts work on every warehouse."
        actions={
          <Button onClick={() => setEdit({ name: "", place: "" })}>
            <Plus className="size-4" aria-hidden /> Add warehouse
          </Button>
        }
      />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {db.warehouses.map((w) => {
          const units = db.products.reduce((a, p) => a + (p.stock[w.id] ?? 0), 0);
          const products = db.products.filter((p) => (p.stock[w.id] ?? 0) > 0).length;
          return (
            <Card key={w.id} className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="truncate text-lg font-extrabold">{w.name}</h2>
                  <p className="text-sm font-semibold text-slate">{w.place || "No address added"}</p>
                </div>
                <Button size="sm" variant="secondary" onClick={() => setEdit({ id: w.id, name: w.name, place: w.place })}>
                  <Pencil className="size-3.5" aria-hidden /> Edit
                </Button>
              </div>
              <div className="mt-5 grid grid-cols-2 gap-2">
                <div className="rounded-2xl bg-paper p-3">
                  <p className="text-xs font-bold text-slate">Units</p>
                  <p className="text-2xl font-extrabold">{units}</p>
                </div>
                <div className="rounded-2xl bg-paper p-3">
                  <p className="text-xs font-bold text-slate">Products</p>
                  <p className="text-2xl font-extrabold">{products}</p>
                </div>
              </div>
            </Card>
          );
        })}
      </div>
      {edit && <WarehouseForm value={edit} onClose={() => setEdit(null)} />}
    </div>
  );
}

function WarehouseForm({ value, onClose }: { value: { id?: string; name: string; place: string }; onClose: () => void }) {
  const db = useDB()!;
  const [name, setName] = useState(value.name);
  const [place, setPlace] = useState(value.place);
  const units = value.id ? db.products.reduce((a, p) => a + (p.stock[value.id!] ?? 0), 0) : 0;
  const dup = db.warehouses.some((w) => w.id !== value.id && w.name.toLowerCase() === name.trim().toLowerCase());
  const err = name.trim().length < 2 ? "Enter a name." : dup ? "This name is already used." : null;
  return (
    <Modal
      open
      onClose={onClose}
      title={value.id ? "Edit warehouse" : "Add warehouse"}
      footer={
        <>
          {value.id && (
            <ConfirmButton
              variant="danger"
              className="mr-auto"
              disabled={units > 0}
              onConfirm={() => {
                writeDB((d) => {
                  d.warehouses = d.warehouses.filter((w) => w.id !== value.id);
                  for (const p of d.products) delete p.stock[value.id!];
                });
                toast("Warehouse deleted");
                onClose();
              }}
            >
              <Trash2 className="size-4" aria-hidden /> Delete
            </ConfirmButton>
          )}
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button
            disabled={!!err}
            onClick={() => {
              writeDB((d) => {
                if (value.id) Object.assign(d.warehouses.find((w) => w.id === value.id)!, { name: name.trim(), place: place.trim() });
                else d.warehouses.push({ id: uid(), name: name.trim(), place: place.trim() });
              });
              toast("Warehouse saved");
              onClose();
            }}
          >
            Save
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <Field label="Name" error={name ? err : null}>
          <Input value={name} onChange={(e) => setName(e.target.value.slice(0, 40))} placeholder="e.g. Main godown" />
        </Field>
        <Field label="Address or note (optional)">
          <Input value={place} onChange={(e) => setPlace(e.target.value.slice(0, 80))} />
        </Field>
        {value.id && units > 0 && (
          <p className="rounded-2xl bg-paper px-4 py-3 text-sm font-semibold text-slate">
            It has {units} units, so it can&apos;t be deleted. Move the stock out first.
          </p>
        )}
      </div>
    </Modal>
  );
}

/* ---------- categories & brands ---------- */

type ListKey = "categories" | "brands";

export function CategoriesPage() {
  const db = useDB();
  if (!db) return null;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Categories & brands" description="Customers filter the catalogue by these. Only ones with products show to customers." />
      <div className="grid gap-6 lg:grid-cols-2">
        <NamedList db={db} listKey="categories" title="Categories" placeholder="e.g. Couple watches" usedBy={(id) => db.products.filter((p) => p.categoryIds.includes(id)).length} />
        <NamedList db={db} listKey="brands" title="Brands" placeholder="e.g. Titan" usedBy={(id) => db.products.filter((p) => p.brandId === id).length} />
      </div>
    </div>
  );
}

function NamedList({
  db,
  listKey,
  title,
  placeholder,
  usedBy,
}: {
  db: DB;
  listKey: ListKey;
  title: string;
  placeholder: string;
  usedBy: (id: string) => number;
}) {
  const [name, setName] = useState("");
  const [edit, setEdit] = useState<{ id: string; name: string } | null>(null);
  const list = db[listKey];
  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const n = name.trim();
    if (n.length < 2) return;
    if (list.some((x) => x.name.toLowerCase() === n.toLowerCase())) return toast(`${n} is already there`, "bad");
    writeDB((d) => {
      d[listKey].push({ id: uid(), name: n });
    });
    setName("");
    toast(`${n} added`);
  };
  return (
    <Card>
      <CardHeader title={title} action={<Badge>{list.length}</Badge>} />
      <form onSubmit={add} className="flex gap-2 border-b border-line p-4">
        <Input value={name} onChange={(e) => setName(e.target.value.slice(0, 40))} placeholder={placeholder} aria-label={`New ${title.toLowerCase()}`} />
        <Button type="submit" disabled={name.trim().length < 2} className="h-12">
          <Plus className="size-4" aria-hidden /> Add
        </Button>
      </form>
      {list.length === 0 ? (
        <Empty title="None yet" />
      ) : (
        <ul className="divide-y divide-line">
          {list.map((x) => {
            const n = usedBy(x.id);
            return (
              <li key={x.id} className="flex items-center justify-between gap-3 px-5 py-3">
                <span className="text-sm font-bold">{x.name}</span>
                <span className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-slate">{n} products</span>
                  <Button size="sm" variant="ghost" aria-label={`Edit ${x.name}`} onClick={() => setEdit(x)}>
                    <Pencil className="size-4" aria-hidden />
                  </Button>
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {edit && (
        <RenameModal
          title={`Edit ${edit.name}`}
          initial={edit.name}
          canDelete={usedBy(edit.id) === 0}
          deleteNote={`${usedBy(edit.id)} products use it, so it can't be deleted.`}
          onClose={() => setEdit(null)}
          onSave={(v) =>
            writeDB((d) => {
              d[listKey].find((y) => y.id === edit.id)!.name = v;
            })
          }
          onDelete={() =>
            writeDB((d) => {
              d[listKey] = d[listKey].filter((y) => y.id !== edit.id);
            })
          }
        />
      )}
    </Card>
  );
}

function RenameModal({
  title,
  initial,
  canDelete,
  deleteNote,
  onClose,
  onSave,
  onDelete,
}: {
  title: string;
  initial: string;
  canDelete: boolean;
  deleteNote: string;
  onClose: () => void;
  onSave: (v: string) => void;
  onDelete: () => void;
}) {
  const [v, setV] = useState(initial);
  return (
    <Modal
      open
      onClose={onClose}
      title={title}
      footer={
        <>
          <ConfirmButton
            variant="danger"
            className="mr-auto"
            disabled={!canDelete}
            onConfirm={() => {
              onDelete();
              toast("Deleted");
              onClose();
            }}
          >
            <Trash2 className="size-4" aria-hidden /> Delete
          </ConfirmButton>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button
            disabled={v.trim().length < 2}
            onClick={() => {
              onSave(v.trim());
              toast("Saved");
              onClose();
            }}
          >
            Save
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="Name">
          <Input value={v} onChange={(e) => setV(e.target.value.slice(0, 40))} />
        </Field>
        {!canDelete && <p className="rounded-2xl bg-paper px-4 py-3 text-sm font-semibold text-slate">{deleteNote}</p>}
      </div>
    </Modal>
  );
}

/* ---------- payment modes ---------- */

export function PaymentModesPage() {
  const db = useDB();
  const [name, setName] = useState("");
  const [acc, setAcc] = useState("");
  const [edit, setEdit] = useState<{ id: string; name: string } | null>(null);
  if (!db) return null;
  const accounts = db.accounts.filter((a) => a.active);
  const used = (id: string) => db.sales.some((s) => s.paymentModeId === id) || db.returns.some((r) => r.refundModeId === id);
  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      <PageHeader
        title="Payment modes"
        description="How customers pay. Each mode pays into a Money Manager account, so a paid sale lands in the right account. Turned-off modes stay in old records but can't be picked for new sales."
      />
      <Card className="max-w-3xl">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const n = name.trim();
            if (n.length < 2 || !acc) return;
            if (db.paymentModes.some((m) => m.name.toLowerCase() === n.toLowerCase())) return toast(`${n} is already there`, "bad");
            writeDB((d) => {
              d.paymentModes.push({ id: uid(), name: n, active: true, accountId: acc });
            });
            setName("");
            toast(`${n} added`);
          }}
          className="grid gap-2 border-b border-line p-3 sm:grid-cols-[1fr_1fr_auto] sm:p-4"
        >
          <Input value={name} onChange={(e) => setName(e.target.value.slice(0, 30))} placeholder="New mode, e.g. Cheque" aria-label="New payment mode" />
          <Select value={acc} onChange={(e) => setAcc(e.target.value)} aria-label="Pays into">
            <option value="">Pays into…</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>{a.name}</option>
            ))}
          </Select>
          <Button type="submit" disabled={name.trim().length < 2 || !acc} className="h-12">
            <Plus className="size-4" aria-hidden /> Add
          </Button>
        </form>
        <ul className="divide-y divide-line">
          {db.paymentModes.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2 sm:px-5">
              <span className="min-w-[8rem] flex-1">
                <Toggle
                  checked={m.active}
                  onChange={(v) =>
                    writeDB((d) => {
                      d.paymentModes.find((x) => x.id === m.id)!.active = v;
                    })
                  }
                  label={m.name}
                  hint={m.active ? "On" : "Off"}
                />
              </span>
              <span className="w-full sm:w-52">
                <Select
                  value={m.accountId ?? ""}
                  aria-label={`${m.name} pays into`}
                  onChange={(e) =>
                    writeDB((d) => {
                      d.paymentModes.find((x) => x.id === m.id)!.accountId = e.target.value || null;
                    })
                  }
                  className="[&_select]:h-10 [&_select]:text-sm"
                >
                  <option value="">No account</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>{a.name}</option>
                  ))}
                </Select>
              </span>
              <Button size="sm" variant="ghost" aria-label={`Edit ${m.name}`} onClick={() => setEdit(m)}>
                <Pencil className="size-4" aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
        <p className="border-t border-line px-4 py-3 text-xs font-semibold text-slate">A mode with no account can&apos;t be used for a Paid sale.</p>
      </Card>
      {edit && (
        <RenameModal
          title={`Edit ${edit.name}`}
          initial={edit.name}
          canDelete={!used(edit.id)}
          deleteNote="It's used in sales records, so it can't be deleted. Turn it off instead."
          onClose={() => setEdit(null)}
          onSave={(v) =>
            writeDB((d) => {
              d.paymentModes.find((x) => x.id === edit.id)!.name = v;
            })
          }
          onDelete={() =>
            writeDB((d) => {
              d.paymentModes = d.paymentModes.filter((x) => x.id !== edit.id);
            })
          }
        />
      )}
    </div>
  );
}
