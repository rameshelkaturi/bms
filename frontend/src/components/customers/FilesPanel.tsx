"use client";

import { useId, useRef, useState } from "react";
import { customerFileUrl, useCustomerFilesQuery, useDeleteCustomerFileMutation, useUploadCustomerFileMutation, type FileScope } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { formatDateTime, formatFileSize } from "@/lib/format";
import type { CustomerFile } from "@/lib/types";
import { Alert, Card, EmptyState, ErrorState, LoadingState } from "@/components/ui/Feedback";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { TextField } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toaster";
import { ACCEPTED_FILES, ACCEPTED_IMAGES, validateFile } from "@/components/orders/files";

/** Customer attachments (FR-028), or measurement reference images (FR-004) when the scope has a profile. */
export function FilesPanel({ scope, canManage, title }: { scope: FileScope; canManage: boolean; title: string }) {
  const toast = useToast();
  const inputId = useId();
  const input = useRef<HTMLInputElement>(null);
  const imagesOnly = !!scope.profileId;
  const accepted = imagesOnly ? ACCEPTED_IMAGES : ACCEPTED_FILES;
  const [caption, setCaption] = useState("");
  const [error, setError] = useState<string>();
  const [removing, setRemoving] = useState<CustomerFile>();
  const { data: files, error: loadError, isLoading, refetch } = useCustomerFilesQuery(scope);
  const [upload, { isLoading: uploading }] = useUploadCustomerFileMutation();
  const [remove, { isLoading: deleting }] = useDeleteCustomerFileMutation();

  const onFiles = async (selected: FileList | null) => {
    setError(undefined);
    const list = Array.from(selected ?? []);
    const problem = list.map((f) => validateFile(f, accepted)).find(Boolean);
    let uploaded = 0;
    if (problem) {
      setError(problem);
    } else {
      for (const file of list) {
        try {
          await upload({ ...scope, file, caption: caption.trim() || undefined }).unwrap();
          uploaded++;
        } catch (err) {
          setError(`${file.name}: ${errorMessage(err)}`);
          break;
        }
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
          <TextField label="Caption" value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={200} hint="Optional." />
          <input ref={input} id={inputId} type="file" multiple accept={accepted} className="sr-only" aria-label={`${title} upload`} onChange={(e) => onFiles(e.target.files)} />
          <Button size="sm" variant="secondary" icon="upload" loading={uploading} onClick={() => input.current?.click()}>
            {imagesOnly ? "Add images" : "Upload files"}
          </Button>
          <p className="text-xs text-charcoal-400">{`JPG, PNG or WebP${imagesOnly ? "" : ", or PDF"}, up to 10 MB each.`}</p>
        </div>
      )}
      {isLoading ? (
        <LoadingState />
      ) : loadError || !files ? (
        <ErrorState error={loadError} onRetry={refetch} />
      ) : files.length === 0 ? (
        <EmptyState icon="paperclip" title={imagesOnly ? "No reference images yet" : "No files yet"} />
      ) : (
        <ul className="grid gap-4 p-5 sm:grid-cols-[repeat(auto-fill,minmax(13rem,1fr))]">
          {files.map((f) => {
            const url = customerFileUrl(scope, f.id);
            return (
              <li key={f.id} className="overflow-hidden rounded-lg border border-champagne-200 bg-white">
                <a href={url} target="_blank" rel="noopener noreferrer" className="block bg-champagne-50">
                  {f.contentType.startsWith("image/") ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={url} alt={f.caption ?? f.fileName} className="h-40 w-full object-cover" loading="lazy" />
                  ) : (
                    <span className="flex h-40 items-center justify-center gap-2 text-sm text-charcoal-500">
                      <Icon name="paperclip" /> PDF document
                    </span>
                  )}
                </a>
                <div className="flex items-start justify-between gap-2 p-3">
                  <div className="min-w-0 text-xs">
                    <p className="truncate text-sm font-medium text-charcoal-800">{f.caption ?? f.fileName}</p>
                    <p className="text-charcoal-400">{`${formatFileSize(f.sizeBytes)} · ${f.uploadedByName} · ${formatDateTime(f.uploadedAt)}`}</p>
                  </div>
                  {canManage && (
                    <button type="button" onClick={() => setRemoving(f)} className="rounded-md p-1 text-charcoal-400 hover:bg-danger-50 hover:text-danger-600" aria-label={`Remove ${f.fileName}`}>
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
        message={`${removing?.fileName ?? ""} will be permanently removed.`}
        confirmLabel="Remove"
        danger
        loading={deleting}
        onClose={() => setRemoving(undefined)}
        onConfirm={async () => {
          if (!removing) return;
          try {
            await remove({ ...scope, fileId: removing.id }).unwrap();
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
