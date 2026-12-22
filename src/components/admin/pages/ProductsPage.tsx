"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Check, ImagePlus, Pencil, Plus, Star, Trash2 } from "lucide-react";
import { uploadPhoto, useAction } from "@/lib/admin/api";
import { nameOf, totalStock, useDB, type Product } from "@/lib/admin/db";
import { formatPrice } from "@/lib/catalogue";
import type { CustomerType } from "@/lib/types";
import { ADMIN_BASE } from "../nav";
import {
  Badge,
  Button,
  Card,
  ConfirmButton,
  Empty,
  Field,
  Input,
  Modal,
  PageHeader,
  SearchBox,
  Select,
  Thumb,
  Toggle,
  toast,
  useOpenFromQuery,
} from "../ui";

const SPEC_LABELS = ["Dial size", "Strap", "Movement", "Water resistance"];

export function ProductsPage() {
  const db = useDB();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [isNew, setIsNew] = useOpenFromQuery();
  const [editing, setEditing] = useState<Product | null>(null);

  const list = useMemo(() => {
    if (!db) return [];
    const s = q.trim().toLowerCase();
    return [...db.products]
      .filter((p) => !cat || p.categoryIds.includes(cat))
      .filter((p) => !s || `${p.name} ${p.code} ${nameOf(db.brands, p.brandId)}`.toLowerCase().includes(s))
      .sort((a, b) => b.createdAt - a.createdAt);
  }, [db, q, cat]);

  if (!db) return null;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Products"
        description="Add watches with photos and the 3 prices. Customers only see the price for their own type."
        actions={
          <Button onClick={() => setIsNew(true)}>
            <Plus className="size-4" aria-hidden /> Add product
          </Button>
        }
      />
      <div className="flex flex-col gap-3 sm:flex-row">
        <SearchBox value={q} onChange={setQ} placeholder="Search name, code or brand" className="sm:max-w-md sm:flex-1" />
        <Select value={cat} onChange={(e) => setCat(e.target.value)} className="sm:w-56" aria-label="Category">
          <option value="">All categories</option>
          {db.categories.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </Select>
      </div>

      {list.length === 0 ? (
        <Card>
          <Empty title="No products found">Add your first product with the button above.</Empty>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {list.map((p) => {
            const t = totalStock(p);
            return (
              <Card key={p.id} className="flex gap-4 p-3">
                <Thumb src={p.photos[0]} className="size-24 sm:size-28" />
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="text-xs font-bold uppercase tracking-[0.12em] text-slate">{nameOf(db.brands, p.brandId)}</span>
                  <span className="truncate text-base font-extrabold">{p.name}</span>
                  <span className="text-xs font-semibold text-slate">
                    {p.code} · {p.categoryIds.map((id) => nameOf(db.categories, id)).join(", ")}
                  </span>
                  <span className="mt-1.5 flex flex-wrap gap-1.5">
                    {t === 0 ? <Badge tone="dark">Sold out</Badge> : <Badge tone={t <= 2 ? "warn" : "ok"}>{t} in stock</Badge>}
                    {p.hidden && <Badge tone="bad">Hidden</Badge>}
                  </span>
                  <span className="mt-auto flex items-center justify-between gap-2 pt-2">
                    <span className="text-sm font-extrabold">{formatPrice(p.prices.regular)}</span>
                    <Button size="sm" variant="secondary" onClick={() => setEditing(p)}>
                      <Pencil className="size-3.5" aria-hidden /> Edit
                    </Button>
                  </span>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {(isNew || editing) && (
        <ProductForm
          product={editing}
          onClose={() => {
            setIsNew(false);
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}

const PHOTO_TARGET = 250_000;

/** Draws the photo at most maxSide px wide or tall and encodes it (WebP, or JPEG if the browser can't make WebP). */
async function encode(bmp: ImageBitmap, maxSide: number, quality: number): Promise<Blob> {
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  const g = c.getContext("2d")!;
  const out = (type: string) => new Promise<Blob | null>((res) => c.toBlob(res, type, quality));
  g.drawImage(bmp, 0, 0, c.width, c.height);
  const webp = await out("image/webp");
  if (webp && webp.type === "image/webp") return webp;
  // JPEG has no transparency: put the photo on white.
  g.globalCompositeOperation = "destination-over";
  g.fillStyle = "#FFFFFF";
  g.fillRect(0, 0, c.width, c.height);
  const jpeg = await out("image/jpeg");
  if (!jpeg) throw new Error("encode");
  return jpeg;
}

/** Resize a photo in the browser (max 1200 px, then smaller if it is still over 250 KB) before uploading. */
async function toWebp(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  try {
    let b = await encode(bmp, 1200, 0.8);
    if (b.size > PHOTO_TARGET) b = await encode(bmp, 1200, 0.7);
    if (b.size > PHOTO_TARGET) b = await encode(bmp, 1000, 0.7);
    if (b.size > PHOTO_TARGET) b = await encode(bmp, 900, 0.65);
    return b;
  } finally {
    bmp.close();
  }
}

function ProductForm({ product, onClose }: { product: Product | null; onClose: () => void }) {
  const db = useDB()!;
  const [run, saving] = useAction();
  const fileRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(product?.name ?? "");
  const [code, setCode] = useState(product?.code ?? `VK-${db.counters.product + 1}`);
  const [brandId, setBrandId] = useState(product?.brandId ?? "");
  const [categoryIds, setCategoryIds] = useState<string[]>(product?.categoryIds ?? []);
  const [prices, setPrices] = useState<Record<CustomerType, string>>({
    wholesale: product ? String(product.prices.wholesale) : "",
    reseller: product ? String(product.prices.reseller) : "",
    regular: product ? String(product.prices.regular) : "",
  });
  const [photos, setPhotos] = useState<string[]>(product?.photos ?? []);
  const [specs, setSpecs] = useState<string[]>(
    SPEC_LABELS.map((l) => product?.specs.find((s) => s.label === l)?.value ?? ""),
  );
  const [stock, setStock] = useState<Record<string, string>>({});
  const [hidden, setHidden] = useState(product?.hidden ?? false);
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);

  const num = (s: string) => Number(s.replace(/[^\d]/g, ""));
  const codeTaken = db.products.some((p) => p.id !== product?.id && p.code.toLowerCase() === code.trim().toLowerCase());
  const errs = {
    name: name.trim().length < 2 ? "Enter the watch name." : null,
    code: !code.trim() ? "Enter a code." : codeTaken ? "Another product has this code." : null,
    brand: !brandId ? "Pick a brand." : null,
    category: categoryIds.length === 0 ? "Pick at least one category." : null,
    prices: (["wholesale", "reseller", "regular"] as const).some((k) => num(prices[k]) <= 0) ? "Enter all 3 prices." : null,
    photos: photos.length === 0 ? "Add at least one photo." : null,
  };
  const warnOrder =
    !errs.prices && !(num(prices.wholesale) <= num(prices.reseller) && num(prices.reseller) <= num(prices.regular))
      ? "Usually wholesale is lowest and normal price is highest. Check the prices."
      : null;
  const ok = Object.values(errs).every((e) => !e);

  async function addFiles(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    try {
      for (const f of Array.from(files).slice(0, 8 - photos.length)) {
        if (!f.type.startsWith("image/")) continue;
        let blob: Blob;
        try {
          blob = await toWebp(f);
        } catch {
          toast("That photo couldn't be opened. Try a JPG or PNG.", "bad");
          return;
        }
        try {
          const url = await uploadPhoto(blob);
          setPhotos((p) => (p.length < 8 && !p.includes(url) ? [...p, url] : p));
        } catch (e) {
          toast(e instanceof Error ? e.message : "The photo couldn't be uploaded. Please try again.", "bad");
          return;
        }
      }
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  const move = (i: number, d: -1 | 1) =>
    setPhotos((p) => {
      const n = [...p];
      [n[i], n[i + d]] = [n[i + d], n[i]];
      return n;
    });

  async function save() {
    setTried(true);
    if (!ok || saving) return;
    const data = {
      name: name.trim(),
      code: code.trim().toUpperCase(),
      brandId,
      categoryIds,
      prices: { wholesale: num(prices.wholesale), reseller: num(prices.reseller), regular: num(prices.regular) },
      photos,
      specs: SPEC_LABELS.map((label, i) => ({ label, value: specs[i].trim() })).filter((s) => s.value),
      hidden,
    };
    const input = product
      ? { id: product.id, ...data }
      : { ...data, openingStock: Object.fromEntries(db.warehouses.map((w) => [w.id, num(stock[w.id] ?? "")])) };
    if (!(await run("product.save", input))) return;
    toast(product ? "Product saved" : "Product added. Customers can see it now.");
    onClose();
  }

  return (
    <Modal
      open
      size="lg"
      onClose={onClose}
      title={product ? `Edit ${product.name}` : "Add product"}
      footer={
        <>
          {product && (
            <ConfirmButton
              variant="danger"
              className="mr-auto"
              disabled={saving}
              onConfirm={async () => {
                if (!(await run("product.delete", { id: product.id }))) return;
                toast("Product deleted");
                onClose();
              }}
            >
              <Trash2 className="size-4" aria-hidden /> Delete
            </ConfirmButton>
          )}
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={() => void save()} disabled={busy || saving}>{product ? "Save product" : "Add product"}</Button>
        </>
      }
    >
      <div className="flex flex-col gap-6">
        <section>
          <p className="text-sm font-bold">Photos</p>
          <p className="mt-0.5 text-xs font-semibold text-slate">Up to 8. The first one is the cover. Photos fill a square frame on the website, as shown here, so keep the watch in the middle.</p>
          <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-5">
            {photos.map((src, i) => (
              <div key={`${i}-${src.slice(-12)}`} className="group relative">
                <Thumb src={src} className="aspect-square w-full border border-line" />
                {i === 0 && (
                  <span className="absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded-full bg-ink px-2 py-0.5 text-[0.65rem] font-bold text-paper">
                    <Star className="size-3" aria-hidden /> Cover
                  </span>
                )}
                <div className="absolute inset-x-1.5 bottom-1.5 flex justify-between gap-1">
                  <span className="flex gap-1">
                    {i > 0 && (
                      <button type="button" aria-label="Move left" onClick={() => move(i, -1)} className="flex size-8 items-center justify-center rounded-full bg-white/95 shadow">
                        <ArrowLeft className="size-4" aria-hidden />
                      </button>
                    )}
                    {i < photos.length - 1 && (
                      <button type="button" aria-label="Move right" onClick={() => move(i, 1)} className="flex size-8 items-center justify-center rounded-full bg-white/95 shadow">
                        <ArrowRight className="size-4" aria-hidden />
                      </button>
                    )}
                  </span>
                  <button
                    type="button"
                    aria-label="Remove photo"
                    onClick={() => setPhotos((p) => p.filter((_, k) => k !== i))}
                    className="flex size-8 items-center justify-center rounded-full bg-white/95 text-[#b3261e] shadow"
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </button>
                </div>
              </div>
            ))}
            {photos.length < 8 && (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={busy}
                className="flex aspect-square w-full flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-line text-sm font-bold text-slate hover:border-ink hover:text-ink"
              >
                <ImagePlus className="size-6" aria-hidden />
                {busy ? "Adding…" : "Add photos"}
              </button>
            )}
          </div>
          <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => addFiles(e.target.files)} />
          {tried && errs.photos && <p className="mt-2 text-sm font-semibold text-[#b3261e]">{errs.photos}</p>}
        </section>

        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Watch name" error={tried ? errs.name : null}>
            <Input value={name} onChange={(e) => setName(e.target.value.slice(0, 60))} placeholder="e.g. Heritage Diver 41" />
          </Field>
          <Field label="Product code" error={tried ? errs.code : null} hint="Customers use it on WhatsApp.">
            <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase().slice(0, 20))} />
          </Field>
          <Field label="Brand" error={tried ? errs.brand : null}>
            <Select value={brandId} onChange={(e) => setBrandId(e.target.value)}>
              <option value="">Pick a brand</option>
              {db.brands.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </Select>
          </Field>
          <Field label="Categories" error={tried ? errs.category : null} hint="Pick every one that fits. A premium men's watch can be in Men and Premium Range." className="sm:col-span-2">
            <div className="flex flex-wrap gap-2">
              {db.categories.map((c) => {
                const on = categoryIds.includes(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setCategoryIds(on ? categoryIds.filter((x) => x !== c.id) : [...categoryIds, c.id])}
                    className={`inline-flex h-10 items-center gap-1.5 rounded-full border px-4 text-sm font-bold transition-colors ${
                      on ? "border-ink bg-ink text-paper" : "border-line bg-white hover:border-slate/50"
                    }`}
                  >
                    {on && <Check className="size-3.5" strokeWidth={3} aria-hidden />}
                    {c.name}
                  </button>
                );
              })}
            </div>
          </Field>
        </div>
        <p className="-mt-3 text-xs font-semibold text-slate">
          Brand or category missing?{" "}
          <Link href={`${ADMIN_BASE}/categories`} className="font-bold text-ink underline">Add it in Categories & brands</Link>
        </p>

        <section>
          <p className="text-sm font-bold">Prices (₹)</p>
          <div className="mt-2 grid grid-cols-3 gap-3">
            {(
              [
                ["wholesale", "Wholesale"],
                ["reseller", "Reseller"],
                ["regular", "Normal"],
              ] as const
            ).map(([k, label]) => (
              <Field key={k} label={label}>
                <Input
                  value={prices[k]}
                  onChange={(e) => setPrices({ ...prices, [k]: e.target.value.replace(/[^\d]/g, "").slice(0, 8) })}
                  inputMode="numeric"
                  placeholder="0"
                />
              </Field>
            ))}
          </div>
          {tried && errs.prices ? (
            <p className="mt-2 text-sm font-semibold text-[#b3261e]">{errs.prices}</p>
          ) : warnOrder ? (
            <p className="mt-2 text-sm font-semibold text-[#7a4b00]">{warnOrder}</p>
          ) : null}
        </section>

        <section>
          <p className="text-sm font-bold">Details (optional)</p>
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            {SPEC_LABELS.map((l, i) => (
              <Field key={l} label={l}>
                <Input
                  value={specs[i]}
                  onChange={(e) => setSpecs(specs.map((s, k) => (k === i ? e.target.value.slice(0, 40) : s)))}
                  placeholder={["e.g. 40 mm", "e.g. Leather, brown", "e.g. Quartz", "e.g. 50 m"][i]}
                />
              </Field>
            ))}
          </div>
        </section>

        {!product ? (
          <section>
            <p className="text-sm font-bold">Opening stock (optional)</p>
            <p className="mt-0.5 text-xs font-semibold text-slate">You can add more later in Stock.</p>
            <div className="mt-2 grid grid-cols-3 gap-3">
              {db.warehouses.map((w) => (
                <Field key={w.id} label={w.name}>
                  <Input
                    value={stock[w.id] ?? ""}
                    onChange={(e) => setStock({ ...stock, [w.id]: e.target.value.replace(/[^\d]/g, "").slice(0, 5) })}
                    inputMode="numeric"
                    placeholder="0"
                  />
                </Field>
              ))}
            </div>
          </section>
        ) : (
          <p className="rounded-2xl bg-paper px-4 py-3 text-sm font-semibold text-slate">
            Stock: {db.warehouses.map((w) => `${w.name} ${product.stock[w.id] ?? 0}`).join(" · ")}. Change it in{" "}
            <Link href={`${ADMIN_BASE}/stock`} className="font-bold text-ink underline">Stock</Link>.
          </p>
        )}

        <Toggle checked={hidden} onChange={setHidden} label="Hide from customers" hint="Keeps the product saved but out of the catalogue." />
      </div>
    </Modal>
  );
}
