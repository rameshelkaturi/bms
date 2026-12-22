"use client";

import { useEffect } from "react";
import { useAppDispatch, useAppSelector } from "@/lib/store";
import { dismissToast, pushToast, type ToastTone } from "@/lib/uiSlice";
import { Icon } from "./Icon";

function ToastItem({ id, tone, message }: { id: number; tone: ToastTone; message: string }) {
  const dispatch = useAppDispatch();
  useEffect(() => {
    const timer = setTimeout(() => dispatch(dismissToast(id)), tone === "error" ? 8000 : 4500);
    return () => clearTimeout(timer);
  }, [dispatch, id, tone]);
  const style = {
    success: "border-success-600/30 text-success-700",
    error: "border-danger-600/30 text-danger-700",
    info: "border-champagne-300 text-charcoal-700",
  }[tone];
  return (
    <div className={`pointer-events-auto flex items-start gap-3 rounded-lg border bg-white px-4 py-3 text-sm shadow-lg ${style}`}>
      <Icon name={tone === "success" ? "check" : tone === "error" ? "alert" : "info"} size={18} className="mt-0.5 shrink-0" />
      <p className="flex-1 text-charcoal-800">{message}</p>
      <button type="button" onClick={() => dispatch(dismissToast(id))} aria-label="Dismiss notification" className="text-charcoal-400 hover:text-charcoal-700">
        <Icon name="close" size={16} />
      </button>
    </div>
  );
}

export function Toaster() {
  const toasts = useAppSelector((s) => s.ui.toasts);
  return (
    <div aria-live="polite" aria-atomic="false" className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex flex-col items-end gap-2 sm:left-auto sm:w-96">
      {toasts.map((toast) => (
        <ToastItem key={toast.id} {...toast} />
      ))}
    </div>
  );
}

export function useToast() {
  const dispatch = useAppDispatch();
  return {
    success: (message: string) => dispatch(pushToast("success", message)),
    error: (message: string) => dispatch(pushToast("error", message)),
    info: (message: string) => dispatch(pushToast("info", message)),
  };
}
