"use client";

/**
 * WaraNusa CMS — Sumber & Atribusi
 * Daftar global sumber (buku, jurnal, situs, museum, arsip) dengan pencarian,
 * filter tipe, form create/edit, dan hapus. Item terkait tertaut ke halaman publik.
 */
import { useEffect, useRef, useState } from "react";
import { api, ApiError } from "@/lib/api-client";
import { useAsyncData } from "@/hooks/use-async-data";
import { useAuth } from "@/lib/auth-store";
import type { Source } from "@/lib/types";
import { SOURCE_TYPES, labelSourceType, type SourceType } from "@/lib/constants";
import { toast } from "sonner";
import { fmtDateID } from "./media-picker";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState, ErrorState } from "@/components/shared/states";
import { useTranslation } from "@/lib/i18n-store";
import { BookMarked, ExternalLink, Pencil, PlusCircle, Search, Trash2 } from "lucide-react";

const SOURCE_BADGE: Record<SourceType, string> = {
  BOOK: "bg-amber-100/80 text-[#7A4B29] border-amber-300/80 shadow-2xs",
  JOURNAL: "bg-[#8C5E3C]/15 text-[#5C341A] border-[#8C5E3C]/30 shadow-2xs",
  WEBSITE: "bg-[#FDF8F0] text-[#7A4B29] border-[#8C5E3C]/25 shadow-2xs",
  MUSEUM: "bg-orange-100/70 text-[#8B3E12] border-orange-300/60 shadow-2xs",
  ARCHIVE: "bg-stone-200/70 text-stone-800 border-stone-300 shadow-2xs",
  OTHER: "bg-amber-50 text-[#8C5E3C] border-amber-200 shadow-2xs",
};

interface FormState {
  itemId: string; // "" = tanpa item
  title: string;
  creator: string;
  url: string;
  sourceType: SourceType;
  accessDate: string;
  attribution: string;
  license: string;
  verificationNote: string;
}

const EMPTY: FormState = {
  itemId: "",
  title: "",
  creator: "",
  url: "",
  sourceType: "WEBSITE",
  accessDate: "",
  attribution: "",
  license: "",
  verificationNote: "",
};

export function SourcesView() {
  const language = useTranslation((s) => s.language);
  const isEn = language === "EN";
  const user = useAuth((s) => s.user);
  const canManage = !!user && (user.role === "SUPER_ADMIN" || user.role === "EDITOR");

  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [type, setType] = useState<string>("ALL");
  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(search.trim()), 400);
    return () => window.clearTimeout(t);
  }, [search]);

  const listQ = useAsyncData(() => api.admin.sources.list({ search: debounced || undefined, type: type === "ALL" ? undefined : type }), [debounced, type]);
  const itemsQ = useAsyncData(() => api.admin.items.list({ pageSize: 48, sort: "title" }), []);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Source | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [busyDeleteId, setBusyDeleteId] = useState<string | null>(null);

  const rows = listQ.data ?? [];
  const itemMap = new Map((itemsQ.data ?? []).map((i) => [i.id, i]));

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY);
    setFieldErrors({});
    setDialogOpen(true);
  };

  const openEdit = (s: Source) => {
    setEditing(s);
    setForm({
      itemId: s.itemId ?? "",
      title: s.title,
      creator: s.creator ?? "",
      url: s.url ?? "",
      sourceType: s.sourceType,
      accessDate: s.accessDate ? s.accessDate.slice(0, 10) : "",
      attribution: s.attribution ?? "",
      license: s.license ?? "",
      verificationNote: s.verificationNote ?? "",
    });
    setFieldErrors({});
    setDialogOpen(true);
  };

  const set = (k: keyof FormState, v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    setFieldErrors((e) => ({ ...e, [k]: "" }));
  };

  const save = async () => {
    const errs: Record<string, string> = {};
    if (!form.title.trim()) errs.title = isEn ? "Source title is required." : "Judul sumber wajib diisi.";
    if (form.url && !/^https?:\/\//i.test(form.url.trim())) errs.url = isEn ? "URL must start with http:// or https://." : "URL harus dimulai http:// atau https://.";
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) {
      toast.error(isEn ? "Please check the source form." : "Periksa kembali formulir sumber.");
      return;
    }
    setSaving(true);
    const payload = {
      itemId: form.itemId || null,
      title: form.title.trim(),
      creator: form.creator.trim() || null,
      url: form.url.trim() || null,
      sourceType: form.sourceType,
      accessDate: form.accessDate || null,
      attribution: form.attribution.trim() || null,
      license: form.license.trim() || null,
      verificationNote: form.verificationNote.trim() || null,
    };
    try {
      if (editing) {
        await api.admin.sources.update(editing.id, payload);
        toast.success(isEn ? `Source "${payload.title}" updated.` : `Sumber “${payload.title}” diperbarui.`);
      } else {
        await api.admin.sources.create(payload);
        toast.success(isEn ? `Source "${payload.title}" added.` : `Sumber “${payload.title}” ditambahkan.`);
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

  const doDelete = async (s: Source) => {
    setBusyDeleteId(s.id);
    try {
      await api.admin.sources.delete(s.id);
      toast.success(isEn ? `Source "${s.title}" deleted.` : `Sumber “${s.title}” dihapus.`);
      await listQ.refetch();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : isEn ? "Failed to delete source." : "Gagal menghapus sumber.");
    } finally {
      setBusyDeleteId(null);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-brand-ink sm:text-2xl">{isEn ? "Sources & Attribution" : "Sumber & Atribusi"}</h1>
          <p className="text-sm text-muted-foreground">
            {isEn ? "Academic and archival references that strengthen cultural content credibility." : "Referensi keilmuan yang memperkuat kredibilitas konten budaya."}
          </p>
        </div>
        {canManage && (
          <Button onClick={openCreate} className="bg-[#8C5E3C] hover:bg-[#6E472D] text-white font-bold cursor-pointer">
            <PlusCircle className="h-4 w-4 mr-1.5" /> {isEn ? "Add Source" : "Sumber"}
          </Button>
        )}
      </div>

      <Card className="p-3">
        <div className="grid gap-2 sm:grid-cols-[1fr_200px]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={isEn ? "Search source title or creator..." : "Cari judul/creator sumber…"}
              className="pl-9"
              aria-label={isEn ? "Search sources" : "Cari sumber"}
            />
          </div>
          <Select value={type} onValueChange={setType}>
            <SelectTrigger aria-label={isEn ? "Filter source type" : "Filter tipe sumber"} className="w-full">
              <SelectValue placeholder={isEn ? "All types" : "Semua tipe"} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">{isEn ? "All Types" : "Semua Tipe"}</SelectItem>
              {SOURCE_TYPES.map((t) => (
                <SelectItem key={t} value={t}>
                  {labelSourceType(t, language)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </Card>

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
            icon={BookMarked}
            title={debounced || type !== "ALL" ? (isEn ? "No matching sources" : "Tidak ada sumber cocok") : isEn ? "No sources yet" : "Belum ada sumber"}
            message={
              debounced || type !== "ALL"
                ? isEn
                  ? "Try changing the keyword or source type."
                  : "Coba ubah kata kunci atau tipe sumber."
                : isEn
                  ? "Add your first reference to strengthen content credibility."
                  : "Tambahkan referensi pertama untuk memperkuat konten."
            }
            className="border-0 bg-transparent"
          />
        ) : (
          <Table className="table-fixed">
            <TableHeader>
              <TableRow>
                <TableHead className="w-[28%] min-w-[160px]">{isEn ? "Title" : "Judul"}</TableHead>
                <TableHead className="hidden w-[14%] md:table-cell">Creator</TableHead>
                <TableHead className="w-[12%] min-w-[90px]">{isEn ? "Type" : "Tipe"}</TableHead>
                <TableHead className="hidden w-[16%] lg:table-cell">{isEn ? "Linked Item" : "Item Terkait"}</TableHead>
                <TableHead className="hidden w-[16%] xl:table-cell">URL</TableHead>
                <TableHead className="hidden w-[14%] sm:table-cell">{isEn ? "Accessed" : "Akses"}</TableHead>
                {canManage && (
                  <TableHead className="w-20 text-right">
                    <span className="sr-only">{isEn ? "Actions" : "Aksi"}</span>
                  </TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((s) => {
                const linked = s.itemId ? itemMap.get(s.itemId) : undefined;
                return (
                  <TableRow key={s.id}>
                    <TableCell className="min-w-0 pr-3">
                      <p className="truncate font-semibold text-brand-ink" title={s.title}>
                        {s.title}
                      </p>
                      {s.license && <p className="truncate text-[11px] text-muted-foreground">{s.license}</p>}
                    </TableCell>
                    <TableCell className="hidden truncate text-sm text-muted-foreground md:table-cell" title={s.creator || "-"}>
                      {s.creator || "-"}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className={`text-[11px] font-semibold whitespace-nowrap ${SOURCE_BADGE[s.sourceType] ?? ""}`}>
                        {labelSourceType(s.sourceType, language)}
                      </Badge>
                    </TableCell>
                    <TableCell className="hidden min-w-0 lg:table-cell">
                      {linked ? (
                        <a
                          href={`#/budaya/${linked.slug}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex max-w-full items-center gap-1 text-xs font-semibold text-[#8C5E3C] hover:text-[#6E472D] hover:underline"
                          title={linked.title}
                        >
                          <span className="truncate">{linked.title}</span>
                          <ExternalLink className="h-3 w-3 shrink-0" aria-hidden />
                        </a>
                      ) : (
                        <span className="text-xs text-muted-foreground">-</span>
                      )}
                    </TableCell>
                    <TableCell className="hidden min-w-0 xl:table-cell">
                      {s.url ? (
                        <a
                          href={s.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex max-w-full items-center gap-1 text-xs text-[#8C5E3C] hover:text-[#6E472D] hover:underline"
                          title={s.url}
                        >
                          <span className="truncate">{s.url.replace(/^https?:\/\//, "")}</span>
                          <ExternalLink className="h-3 w-3 shrink-0" aria-hidden />
                        </a>
                      ) : (
                        <span className="text-xs text-muted-foreground">-</span>
                      )}
                    </TableCell>
                    <TableCell className="hidden whitespace-nowrap text-xs text-muted-foreground sm:table-cell">
                      {fmtDateID(s.accessDate)}
                    </TableCell>
                    {canManage && (
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="icon" className="h-8 w-8 text-stone-600 hover:text-[#8C5E3C] hover:bg-amber-100/50" onClick={() => openEdit(s)} aria-label={isEn ? `Edit source ${s.title}` : `Edit sumber ${s.title}`}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <ConfirmDialog
                            trigger={
                              <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive hover:bg-red-50" aria-label={isEn ? `Delete source ${s.title}` : `Hapus sumber ${s.title}`}>
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            }
                            title={isEn ? "Delete reference source?" : "Hapus referensi sumber?"}
                            description={isEn ? `Source "${s.title}" will be permanently deleted.` : `Sumber “${s.title}” akan dihapus secara permanen.`}
                            confirmLabel={isEn ? "Yes, delete" : "Ya, hapus"}
                            destructive
                            loading={busyDeleteId === s.id}
                            onConfirm={() => void doDelete(s)}
                          />
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </Card>
      <p className="text-xs text-muted-foreground">{isEn ? `Total ${rows.length} sources.` : `Total ${rows.length} sumber.`}</p>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{editing ? `${isEn ? "Edit Source" : "Edit Sumber"} — ${editing.title}` : isEn ? "New Source" : "Sumber Baru"}</DialogTitle>
            <DialogDescription>
              {isEn ? "Record complete references for attribution & verification." : "Catat referensi secara lengkap untuk atribusi & verifikasi."}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="so-item">{isEn ? "Linked Cultural Item (optional)" : "Objek Budaya Terkait (opsional)"}</Label>
              <Select value={form.itemId || "NONE"} onValueChange={(v) => set("itemId", v === "NONE" ? "" : v)}>
                <SelectTrigger id="so-item" className="w-full">
                  <SelectValue placeholder={isEn ? "Not linked to an item" : "Tidak terkait item"} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="NONE">{isEn ? "— Not linked to an item —" : "— Tidak terkait item —"}</SelectItem>
                  {(itemsQ.data ?? []).map((i) => (
                    <SelectItem key={i.id} value={i.id}>
                      {i.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="so-title">
                {isEn ? "Title" : "Judul"} <span className="text-destructive">*</span>
              </Label>
              <Input id="so-title" value={form.title} onChange={(e) => set("title", e.target.value)} placeholder={isEn ? "e.g. Encyclopedia of Nusantara Culture" : "cth. Ensikologi Budaya Nusantara"} aria-required="true" aria-invalid={!!fieldErrors.title} />
              {fieldErrors.title && <p className="text-xs font-medium text-destructive">{fieldErrors.title}</p>}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="so-creator">{isEn ? "Creator / Author" : "Creator / Penulis"}</Label>
                <Input id="so-creator" value={form.creator} onChange={(e) => set("creator", e.target.value)} placeholder={isEn ? "e.g. WaraNusa Team" : "cth. Tim WaraNusa"} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="so-type">{isEn ? "Source Type" : "Tipe Sumber"}</Label>
                <Select value={form.sourceType} onValueChange={(v) => set("sourceType", v)}>
                  <SelectTrigger id="so-type" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SOURCE_TYPES.map((t) => (
                      <SelectItem key={t} value={t}>
                        {labelSourceType(t, language)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="so-url">URL</Label>
              <Input id="so-url" type="url" value={form.url} onChange={(e) => set("url", e.target.value)} placeholder="https://…" aria-invalid={!!fieldErrors.url} />
              {fieldErrors.url && <p className="text-xs font-medium text-destructive">{fieldErrors.url}</p>}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="so-attr">{isEn ? "Attribution" : "Atribusi"}</Label>
                <Input id="so-attr" value={form.attribution} onChange={(e) => set("attribution", e.target.value)} placeholder={isEn ? "e.g. National Museum Documentation" : "cth. Dokumentasi Museum Nasional"} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="so-license">{isEn ? "License" : "Lisensi"}</Label>
                <Input id="so-license" value={form.license} onChange={(e) => set("license", e.target.value)} placeholder={isEn ? "e.g. CC BY-SA 4.0" : "cth. CC BY-SA 4.0"} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="so-date">{isEn ? "Access Date" : "Tanggal Akses"}</Label>
              <Input id="so-date" type="date" value={form.accessDate} onChange={(e) => set("accessDate", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="so-note">{isEn ? "Verification Note" : "Catatan Verifikasi"}</Label>
              <Textarea
                id="so-note"
                value={form.verificationNote}
                onChange={(e) => set("verificationNote", e.target.value)}
                rows={2}
                placeholder={isEn ? "e.g. Verified by editor — cross-checked with 2 other sources" : "cth. Diverifikasi editor — informasi cocok dengan 2 sumber lain"}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDialogOpen(false)} disabled={saving}>
              {isEn ? "Cancel" : "Batal"}
            </Button>
            <Button onClick={() => void save()} disabled={saving} className="bg-[#8C5E3C] hover:bg-[#6E472D] text-white font-bold">
              {saving && <span className="mr-1 inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" aria-hidden />}
              {editing ? (isEn ? "Save Changes" : "Simpan Perubahan") : isEn ? "Add Source" : "Tambah Sumber"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
