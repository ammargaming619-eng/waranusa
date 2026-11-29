"use client";

/**
 * WaraNusa CMS — Kelola Kategori
 * Tabel + dialog create/edit (slug otomatis dari nama, ikon lucide, urutan tampil).
 */
import { useState } from "react";
import { api, ApiError } from "@/lib/api-client";
import { useAsyncData } from "@/hooks/use-async-data";
import { useAuth } from "@/lib/auth-store";
import type { Category } from "@/lib/types";
import { toast } from "sonner";
import { slugify } from "./media-picker";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState, ErrorState } from "@/components/shared/states";
import { useTranslation } from "@/lib/i18n-store";
import {
  BookOpen,
  Drama,
  Landmark,
  Music,
  Palette,
  Pencil,
  PlusCircle,
  Shapes,
  Shirt,
  Theater,
  Trash2,
  UtensilsCrossed,
  type LucideIcon,
} from "lucide-react";

const ICON_OPTIONS: { value: string; label: string; labelEn: string; icon: LucideIcon }[] = [
  { value: "landmark", label: "Landmark & Bangunan", labelEn: "Landmarks & Architecture", icon: Landmark },
  { value: "shirt", label: "Pakaian & Tekstil", labelEn: "Attire & Textiles", icon: Shirt },
  { value: "music", label: "Musik & Alat Musik", labelEn: "Music & Instruments", icon: Music },
  { value: "drama", label: "Seni Pertunjukan", labelEn: "Performing Arts", icon: Drama },
  { value: "utensils-crossed", label: "Kuliner", labelEn: "Culinary", icon: UtensilsCrossed },
  { value: "book-open", label: "Sastra & Naskah", labelEn: "Literature & Manuscripts", icon: BookOpen },
  { value: "palette", label: "Seni Rupa & Kriya", labelEn: "Fine Arts & Crafts", icon: Palette },
  { value: "theater", label: "Teater & Ritual", labelEn: "Theater & Rituals", icon: Theater },
];

export function CategoryIcon({ name, className }: { name?: string | null; className?: string }) {
  const found = ICON_OPTIONS.find((o) => o.value === name);
  const Icon = found?.icon ?? Shapes;
  return <Icon className={className} aria-hidden />;
}

interface FormState {
  name: string;
  slug: string;
  description: string;
  icon: string;
  sortOrder: string;
}

const EMPTY: FormState = { name: "", slug: "", description: "", icon: "landmark", sortOrder: "0" };

export function CategoriesView() {
  const isEn = useTranslation((s) => s.language === "EN");
  const user = useAuth((s) => s.user);
  const canManage = !!user && (user.role === "SUPER_ADMIN" || user.role === "EDITOR");

  const listQ = useAsyncData(() => api.admin.categories.list(), []);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [slugTouched, setSlugTouched] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [busyDeleteId, setBusyDeleteId] = useState<string | null>(null);

  const rows = listQ.data ?? [];

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY);
    setSlugTouched(false);
    setFieldErrors({});
    setDialogOpen(true);
  };

  const openEdit = (c: Category) => {
    setEditing(c);
    setForm({ name: c.name, slug: c.slug, description: c.description ?? "", icon: c.icon ?? "landmark", sortOrder: "0" });
    setSlugTouched(true);
    setFieldErrors({});
    setDialogOpen(true);
  };

  const set = (k: keyof FormState, v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    setFieldErrors((e) => ({ ...e, [k]: "" }));
  };

  const save = async () => {
    const errs: Record<string, string> = {};
    if (!form.name.trim()) errs.name = isEn ? "Category name is required." : "Nama kategori wajib diisi.";
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) {
      toast.error(isEn ? "Please check the category form." : "Periksa kembali formulir kategori.");
      return;
    }
    setSaving(true);
    const payload = {
      name: form.name.trim(),
      slug: form.slug.trim() || undefined,
      description: form.description.trim() || undefined,
      icon: form.icon || undefined,
      sortOrder: Number(form.sortOrder) || 0,
    };
    try {
      if (editing) {
        await api.admin.categories.update(editing.id, payload);
        toast.success(isEn ? `Category "${payload.name}" updated.` : `Kategori “${payload.name}” diperbarui.`);
      } else {
        await api.admin.categories.create(payload);
        toast.success(isEn ? `Category "${payload.name}" added.` : `Kategori “${payload.name}” ditambahkan.`);
      }
      setDialogOpen(false);
      await listQ.refetch();
    } catch (e) {
      if (e instanceof ApiError) {
        if (e.fields) setFieldErrors(e.fields);
        toast.error(e.message);
      } else {
        toast.error(isEn ? "An unexpected error occurred." : "Terjadi kesalahan tak terduga.");
      }
    } finally {
      setSaving(false);
    }
  };

  const doDelete = async (c: Category) => {
    setBusyDeleteId(c.id);
    try {
      await api.admin.categories.delete(c.id);
      toast.success(isEn ? `Category "${c.name}" deleted.` : `Kategori “${c.name}” dihapus.`);
      await listQ.refetch();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : isEn ? "Failed to delete category." : "Gagal menghapus kategori.");
    } finally {
      setBusyDeleteId(null);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-brand-ink sm:text-2xl">{isEn ? "Categories" : "Kategori"}</h1>
          <p className="text-sm text-muted-foreground">
            {isEn ? "Cultural item classifications for the catalog & exploration filters." : "Pengelompokan objek budaya untuk katalog & filter jelajah."}
          </p>
        </div>
        {canManage && (
          <Button onClick={openCreate} className="bg-[#8C5E3C] hover:bg-[#6E472D] text-white font-bold cursor-pointer">
            <PlusCircle className="h-4 w-4 mr-1.5" /> {isEn ? "Add Category" : "Kategori"}
          </Button>
        )}
      </div>

      <Card className="overflow-hidden">
        {listQ.error ? (
          <ErrorState message={listQ.error} onRetry={listQ.refetch} className="m-4" />
        ) : listQ.loading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-11 rounded-lg" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            icon={Shapes}
            title={isEn ? "No categories yet" : "Belum ada kategori"}
            message={isEn ? "Create your first category to group cultural items." : "Buat kategori pertama untuk mengelompokkan objek budaya."}
            className="border-0 bg-transparent"
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{isEn ? "Name" : "Nama"}</TableHead>
                <TableHead className="hidden font-mono sm:table-cell">Slug</TableHead>
                <TableHead className="hidden md:table-cell">{isEn ? "Description" : "Deskripsi"}</TableHead>
                <TableHead className="text-right">{isEn ? "Items" : "Objek"}</TableHead>
                {canManage && (
                  <TableHead className="w-28 text-right">
                    <span className="sr-only">{isEn ? "Actions" : "Aksi"}</span>
                  </TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((c) => (
                <TableRow key={c.id}>
                  <TableCell>
                    <span className="flex items-center gap-2.5 font-semibold text-brand-ink">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-[#8C5E3C] border border-amber-200/60 shadow-2xs">
                        <CategoryIcon name={c.icon} className="h-4 w-4" />
                      </span>
                      {c.name}
                    </span>
                  </TableCell>
                  <TableCell className="hidden font-mono text-xs text-muted-foreground sm:table-cell">{c.slug}</TableCell>
                  <TableCell className="hidden max-w-72 truncate text-sm text-muted-foreground md:table-cell" title={c.description ?? ""}>
                    {c.description || "-"}
                  </TableCell>
                  <TableCell className="text-right">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold font-mono bg-amber-100/70 text-[#7A4B29] border border-amber-300/60 tabular-nums">
                      {c.itemCount ?? 0}
                    </span>
                  </TableCell>
                  {canManage && (
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(c)} aria-label={isEn ? `Edit category ${c.name}` : `Edit kategori ${c.name}`}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <ConfirmDialog
                          trigger={
                            <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive" aria-label={isEn ? `Delete category ${c.name}` : `Hapus kategori ${c.name}`}>
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          }
                          title={isEn ? "Delete category?" : "Hapus kategori?"}
                          description={
                            isEn
                              ? `Category "${c.name}" will be deleted. If still linked to cultural items, the server will reject the request.`
                              : `Kategori “${c.name}” akan dihapus. Jika masih dipakai objek budaya, server akan menolak.`
                          }
                          confirmLabel={isEn ? "Yes, delete" : "Ya, hapus"}
                          destructive
                          loading={busyDeleteId === c.id}
                          onConfirm={() => void doDelete(c)}
                        />
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
      <p className="text-xs text-muted-foreground">{isEn ? `Total ${rows.length} categories.` : `Total ${rows.length} kategori.`}</p>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? `${isEn ? "Edit Category" : "Edit Kategori"} — ${editing.name}` : isEn ? "New Category" : "Kategori Baru"}</DialogTitle>
            <DialogDescription>
              {isEn ? "Slug is generated automatically from the name and can be customized." : "Slug dibuat otomatis dari nama dan dapat disesuaikan."}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="c-name">
                {isEn ? "Name" : "Nama"} <span className="text-destructive">*</span>
              </Label>
              <Input
                id="c-name"
                value={form.name}
                onChange={(e) => {
                  const v = e.target.value;
                  setForm((f) => ({ ...f, name: v, slug: !slugTouched ? slugify(v) : f.slug }));
                  setFieldErrors((er) => ({ ...er, name: "" }));
                }}
                placeholder={isEn ? "e.g. Traditional Musical Instruments" : "cth. Alat Musik Tradisional"}
                aria-required="true"
                aria-invalid={!!fieldErrors.name}
              />
              {fieldErrors.name && <p className="text-xs font-medium text-destructive">{fieldErrors.name}</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="c-slug">Slug</Label>
              <Input
                id="c-slug"
                value={form.slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  set("slug", e.target.value);
                }}
                onBlur={() => set("slug", slugify(form.slug))}
                placeholder="alat-musik-tradisional"
                className="font-mono text-sm"
              />
              {fieldErrors.slug && <p className="text-xs font-medium text-destructive">{fieldErrors.slug}</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="c-desc">{isEn ? "Description" : "Deskripsi"}</Label>
              <Textarea id="c-desc" value={form.description} onChange={(e) => set("description", e.target.value)} rows={3} placeholder={isEn ? "Describe the category scope..." : "Jelaskan cakupan kategori…"} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="c-icon">{isEn ? "Icon" : "Ikon"}</Label>
                <Select value={form.icon} onValueChange={(v) => set("icon", v)}>
                  <SelectTrigger id="c-icon" className="w-full">
                    <span className="flex items-center gap-2">
                      <CategoryIcon name={form.icon} className="h-4 w-4 text-[#8C5E3C]" />
                      <SelectValue />
                    </span>
                  </SelectTrigger>
                  <SelectContent>
                    {ICON_OPTIONS.map((o) => (
                      <SelectItem key={o.value} value={o.value}>
                        <span className="flex items-center gap-2">
                          <o.icon className="h-4 w-4 text-[#8C5E3C]" aria-hidden />
                          {isEn ? o.labelEn : o.label}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="c-sort">{isEn ? "Display Order" : "Urutan Tampil"}</Label>
                <Input id="c-sort" type="number" value={form.sortOrder} onChange={(e) => set("sortOrder", e.target.value)} className="tabular-nums" />
                <p className="text-xs text-muted-foreground">{isEn ? "Lower numbers appear first." : "Angka kecil tampil lebih dulu."}</p>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDialogOpen(false)} disabled={saving}>
              {isEn ? "Cancel" : "Batal"}
            </Button>
            <Button onClick={() => void save()} disabled={saving} className="bg-[#8C5E3C] hover:bg-[#6E472D] text-white font-bold">
              {saving && <span className="mr-1 inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" aria-hidden />}
              {editing ? (isEn ? "Save Changes" : "Simpan Perubahan") : isEn ? "Add Category" : "Tambah Kategori"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
