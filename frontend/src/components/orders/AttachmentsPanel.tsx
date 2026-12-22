"use client";

import { useRef, useState } from "react";
import { attachmentUrl, useDeleteAttachmentMutation, useUploadAttachmentMutation } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { formatDateTime, formatFileSize } from "@/lib/format";
import type { OrderAttachment, OrderItem } from "@/lib/types";
import { Alert, Card, EmptyState } from "@/components/ui/Feedback";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { SelectField, TextField } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toaster";
import { ACCEPTED_FILES, validateFile } from "./files";

/** Design reference images and documents (FR-028). Images preview inline; PDFs download. */
export function AttachmentsPanel({
  orderId,
  customerId,
  attachments,
  items,
  fixedItemId,
  canManage,
  title = "Reference files",
}: {
  orderId: number;
  customerId: number;
  attachments: OrderAttachment[];
  items?: OrderItem[];
  fixedItemId?: number;
  canManage: boolean;
  title?: string;
}) {
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [itemId, setItemId] = useState<string>(fixedItemId ? String(fixedItemId) : "");
  const [caption, setCaption] = useState("");
  const [error, setError] = useState<string>();
  const [removing, setRemoving] = useState<OrderAttachment>();
  const [upload, { isLoading }] = useUploadAttachmentMutation();
  const [remove, { isLoading: deleting }] = useDeleteAttachmentMutation();
  const garmentLabel = (id?: number) => {
    const item = items?.find((i) => i.id === id);
    return item ? `${item.garmentCode} · ${item.garmentTypeName}` : undefined;
  };

  const onFiles = async (files: FileList | null) => {
    setError(undefined);
    const list = Array.from(files ?? []);
    for (const file of list) {
      const problem = validateFile(file);
      if (problem) {
        setError(problem);
        return;
      }
    }
    let uploaded = 0;
    for (const file of list) {
      try {
        await upload({ id: orderId, customerId, file, itemId: itemId ? Number(itemId) : undefined, caption: caption.trim() || undefined }).unwrap();
        uploaded++;
      } catch (err) {
        setError(`${file.name}: ${errorMessage(err)}`);
        break;
      }
    }
    if (uploaded) {
      toast.success(uploaded === 1 ? "File uploaded." : `${uploaded} files uploaded.`);
      setCaption("");
    }
    if (input.current) input.current.value = "";
  };

  return (
    <Card title={title}>
      {canManage && (
        <div className="space-y-3 border-b border-champagne-100 p-5">
          {error && <Alert tone="danger">{error}</Alert>}
          <div className="grid gap-3 sm:grid-cols-2">
            {!fixedItemId && items && items.length > 0 && (
              <SelectField label="For garment" value={itemId} onChange={(e) => setItemId(e.target.value)}>
                <option value="">Whole order</option>
                {items
                  .filter((i) => i.status !== "CANCELLED")
                  .map((i) => (
                    <option key={i.id} value={i.id}>
                      {`${i.garmentCode} · ${i.garmentTypeName}`}
                    </option>
                  ))}
              </SelectField>
            )}
            <TextField label="Caption" value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={200} hint="Optional, for example 'neckline reference'." />
          </div>
          <input ref={input} id={`upload-${orderId}-${fixedItemId ?? "order"}`} type="file" multiple accept={ACCEPTED_FILES} className="sr-only" onChange={(e) => onFiles(e.target.files)} />
          <Button size="sm" variant="secondary" icon="upload" loading={isLoading} onClick={() => input.current?.click()}>
            Upload files
          </Button>
          <p className="text-xs text-charcoal-400">JPG, PNG, WebP or PDF, up to 10 MB each.</p>
        </div>
      )}
      {attachments.length === 0 ? (
        <EmptyState icon="paperclip" title="No reference files yet" />
      ) : (
        <ul className="grid gap-4 p-5 sm:grid-cols-2">
          {attachments.map((a) => {
            const url = attachmentUrl(orderId, a.id);
            const image = a.contentType.startsWith("image/");
            return (
              <li key={a.id} className="overflow-hidden rounded-lg border border-champagne-200 bg-white">
                <a href={url} target="_blank" rel="noopener noreferrer" className="block bg-champagne-50">
                  {image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={url} alt={a.caption ?? a.fileName} className="h-40 w-full object-cover" loading="lazy" />
                  ) : (
                    <span className="flex h-40 items-center justify-center gap-2 text-sm text-charcoal-500">
                      <Icon name="paperclip" /> PDF document
                    </span>
                  )}
                </a>
                <div className="flex items-start justify-between gap-2 p-3">
                  <div className="min-w-0 text-xs">
                    <p className="truncate text-sm font-medium text-charcoal-800">{a.caption ?? a.fileName}</p>
                    {!fixedItemId && <p className="text-charcoal-500">{garmentLabel(a.itemId) ?? "Whole order"}</p>}
                    <p className="text-charcoal-400">{`${formatFileSize(a.sizeBytes)} · ${a.uploadedByName} · ${formatDateTime(a.uploadedAt)}`}</p>
                  </div>
                  {canManage && (
                    <button type="button" onClick={() => setRemoving(a)} className="rounded-md p-1 text-charcoal-400 hover:bg-danger-50 hover:text-danger-600" aria-label={`Remove ${a.fileName}`}>
                      <Icon name="trash" size={16} />
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <ConfirmDialog
        open={!!removing}
        title="Remove file?"
        message={`${removing?.fileName ?? ""} will be removed from this order.`}
        confirmLabel="Remove"
        danger
        loading={deleting}
        onClose={() => setRemoving(undefined)}
        onConfirm={async () => {
          if (!removing) return;
          try {
            await remove({ id: orderId, customerId, attachmentId: removing.id }).unwrap();
            toast.success("File removed.");
          } catch (err) {
            toast.error(errorMessage(err));
          }
          setRemoving(undefined);
        }}
      />
    </Card>
  );
}
