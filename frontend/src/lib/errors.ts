import type { FetchBaseQueryError } from "@reduxjs/toolkit/query";
import type { SerializedError } from "@reduxjs/toolkit";
import type { Problem } from "./types";

/** User-facing messages for API problem codes. */
const ERROR_MESSAGES: Record<string, string> = {
  ADDRESS_NOT_FOUND: "That address no longer exists.",
  ADVANCE_REQUIRES_CONFIRMATION: "Confirm the order to record an advance payment.",
  ALTERATION_ALREADY_OPEN: "This garment is already in alteration.",
  ALTERATION_NOT_ALLOWED: "Alterations can be requested after a trial, during quality check or when the garment is ready.",
  ATTACHMENT_NOT_FOUND: "That file no longer exists.",
  BILL_ALREADY_RECORDED: "This supplier bill is already recorded.",
  CONCURRENT_UPDATE: "Someone else saved changes at the same time. Reload and try again.",
  CSRF_REJECTED: "Your session security token expired. Please try again.",
  CUSTOMER_ALREADY_ACTIVE: "This customer is already active.",
  CUSTOMER_ALREADY_INACTIVE: "This customer is already inactive.",
  CUSTOMER_INACTIVE: "Reactivate the customer before making changes.",
  CUSTOMER_NOT_FOUND: "Customer not found.",
  DATA_CONFLICT: "This change conflicts with existing data.",
  DISCOUNT_EXCEEDS_SUBTOTAL: "The discount can't be more than the garments total.",
  FIELD_TYPE_IMMUTABLE: "A saved field's type can't be changed. Add a new field instead.",
  FILE_TOO_LARGE: "Files must be 10 MB or smaller.",
  FORBIDDEN: "You don't have permission to do that.",
  GARMENT_TYPE_EXISTS: "A garment type with this code already exists.",
  GARMENT_TYPE_INACTIVE: "This garment type is inactive.",
  GARMENT_TYPE_NOT_FOUND: "Garment type not found.",
  INTERNAL_ERROR: "Something went wrong on our side. Please try again.",
  INVALID_CREDENTIALS: "Email or password is incorrect.",
  INVALID_PARAMETER: "The request contained an invalid value.",
  INVALID_RANGE: "Choose a date range of at most three months.",
  INVALID_RESET_TOKEN: "This reset link is invalid or has expired. Request a new one.",
  INVALID_SORT: "That sort order isn't supported.",
  INVALID_TASK_TRANSITION: "That status change isn't allowed for this task.",
  INVALID_TRANSITION: "That status change isn't allowed for this garment.",
  INSUFFICIENT_STOCK: "There isn't enough stock.",
  INVENTORY_ITEM_INACTIVE: "This stock item is inactive.",
  INVENTORY_ITEM_NOT_FOUND: "Stock item not found.",
  ITEM_CLOSED: "Delivered or cancelled garments can't be changed.",
  ITEM_INCOMPLETE: "Garments added to a confirmed order need a price and measurements.",
  ITEM_NOT_FOUND: "Garment not found in this order.",
  ITEM_NOT_IN_PRODUCTION: "This garment isn't in production.",
  LAST_ITEM: "This is the only garment left. Cancel the whole order instead.",
  LAST_OWNER: "At least one active owner is required.",
  LOGIN_LOCKED: "Too many failed attempts. Please wait a few minutes and try again.",
  MALFORMED_REQUEST: "The request couldn't be read. Please check your entries.",
  MEASUREMENTS_LOCKED: "Measurements can't be changed after cutting has started.",
  MEASUREMENTS_REQUIRED: "Add measurements for this garment first.",
  NETWORK: "Can't reach the server. Check your connection and try again.",
  NOT_FOUND: "We couldn't find that record.",
  ORDER_ALREADY_CANCELLED: "This order is already cancelled.",
  ORDER_CLOSED: "Delivered or cancelled orders can't be changed.",
  ORDER_EMPTY: "Add at least one garment before confirming.",
  ORDER_HAS_DELIVERIES: "Some garments were already delivered. Cancel the remaining garments individually.",
  ORDER_INCOMPLETE: "Complete the order before confirming it.",
  ORDER_IS_DRAFT: "Remove the garment from the draft instead.",
  ORDER_NOT_ACTIVE: "Garment status can be updated only for confirmed orders that are still open.",
  ORDER_NOT_CANCELLED: "Only cancelled orders can be reopened.",
  ORDER_NOT_DRAFT: "Only draft orders can be changed this way.",
  ORDER_NOT_FOUND: "Order not found.",
  PASSWORD_CHANGE_REQUIRED: "Please change your password to continue.",
  PAYMENT_EXCEEDS_BALANCE: "The amount is more than the balance due.",
  PAYMENT_NOT_ALLOWED: "Payments can be recorded only for confirmed orders.",
  PERMISSION_OWNER_ONLY: "That permission is reserved for the owner.",
  PROFILE_HAS_NO_MEASUREMENTS: "This measurement profile has no saved measurements yet.",
  PROFILE_INACTIVE: "This measurement profile is inactive.",
  PROFILE_LABEL_EXISTS: "This customer already has a profile with that name for this garment.",
  PROFILE_MISMATCH: "This measurement profile belongs to a different customer or garment type.",
  PROFILE_NOT_FOUND: "Measurement profile not found.",
  RECEIPT_TOTAL_TOO_LARGE: "The purchase total is too large.",
  SKU_EXISTS: "Another stock item already uses this SKU.",
  STOCK_TOO_LARGE: "The stock quantity would be too large.",
  SUPPLIER_EXISTS: "A supplier with this name already exists.",
  SUPPLIER_INACTIVE: "Reactivate the supplier first.",
  SUPPLIER_NOT_FOUND: "Supplier not found.",
  UNIT_LOCKED: "The unit can't change once stock has moved.",
  QC_CHECKLIST_FAILED: "Some checklist items aren't ticked. Tick every item or record the check as failed.",
  QC_NOT_IN_PROGRESS: "Move the garment to Quality check first.",
  ROLE_LOCKED: "This role's permissions can't be changed.",
  ROLE_NOT_FOUND: "Role not found.",
  SAME_VERSION: "Choose two different versions to compare.",
  SESSION_REVOKED: "Your session has ended. Please sign in again.",
  STAFF_EMAIL_EXISTS: "A staff account already uses this email.",
  STAFF_NOT_FOUND: "Staff member not found.",
  STAFF_RESET_SELF: "Use 'My account' to change your own password.",
  STAFF_SELF_LOCKOUT: "You can't change your own role or deactivate yourself.",
  STAGE_DISABLED: "That production stage is switched off in production settings.",
  STAGE_NOT_FOUND: "Production stage not found.",
  STAGE_REQUIRED: "This stage is part of every garment's production and can't be switched off.",
  STALE_RECORD: "This record was changed by someone else. Reload to see the latest version.",
  TASK_ALREADY_OPEN: "This garment already has an open task of that type.",
  TASK_CLOSED: "Finished or cancelled tasks can't be changed.",
  TASK_NOT_FOUND: "Task not found.",
  TASK_OPEN: "Finish or cancel the open task for this stage before moving the garment on.",
  TASK_OUT_OF_SEQUENCE: "This garment hasn't reached the stage for that work yet.",
  TASK_STARTED: "Work has started on this task. Reassign it instead of removing the tailor.",
  TASK_UNASSIGNED: "Assign a tailor before starting this task.",
  TEMPLATE_EMPTY: "A template needs at least one active field.",
  TEMPLATE_NOT_FOUND: "Template not found.",
  TOO_MANY_ATTACHMENTS: "This order already has the maximum number of files.",
  TOO_MANY_FILES: "The maximum number of files has been reached.",
  TOO_MANY_ITEMS: "An order can have at most 30 garments.",
  TOTAL_BELOW_PAID: "The order total can't be less than the amount already paid.",
  TRIAL_ALREADY_SCHEDULED: "This garment already has a trial booked. Reschedule it instead.",
  TRIAL_CLOSED: "This trial is already completed or cancelled.",
  TRIAL_NOT_FOUND: "Trial not found.",
  TRIAL_NOT_IN_PROGRESS: "Move the garment to Trial before recording the trial result.",
  UNAUTHENTICATED: "Please sign in to continue.",
  UNKNOWN: "Something went wrong. Please try again.",
  UNKNOWN_PERMISSION: "Unknown permission.",
  UNSUPPORTED_FILE_TYPE: "Upload a JPG, PNG or WebP image, or a PDF.",
  VALIDATION_FAILED: "Please correct the highlighted fields.",
  VALUES_NOT_ALLOWED: "Saved measurements are copied as they are. Use order-only measurements to adjust values.",
  VERSION_CONFLICT: "Someone recorded a newer version while you were editing. Review the latest values before saving again.",
  VERSION_NOT_FOUND: "Version not found.",
};

/** User-facing messages for field validation codes. */
const VALIDATION_MESSAGES: Record<string, string> = {
  AFTER_GARMENT_DUE: "Some garments are due before this date. Change their due dates first.",
  AFTER_PROMISED_DATE: "The due date can't be after the order's delivery date.",
  BEFORE_GARMENT_DUE: "Some garments are due after this date. Change their due dates first.",
  BEFORE_ORDER_DATE: "This date can't be earlier than the order date.",
  BOOLEAN: "Choose yes or no.",
  CHOICE: "Choose one of the listed options.",
  DUPLICATE: "This value is used more than once.",
  EMAIL: "Enter a valid email address.",
  EMPTY: "Enter at least one measurement.",
  FORMAT: "Enter a valid mobile number.",
  FUTURE_DATE: "The date can't be in the future.",
  GARMENT_NOT_CONFIRMED: "Materials can be used only on confirmed garments.",
  GARMENT_UNKNOWN: "No garment has this code.",
  INACTIVE: "Choose an active garment type.",
  INVALID: "This value isn't valid.",
  LENGTH: "This text is too long.",
  LOCKED: "This can't be changed after the order is confirmed.",
  NOT_ASSIGNABLE: "Choose an active staff member who takes tailoring work.",
  NUMBER: "Enter a number.",
  PASSWORD_CONTAINS_EMAIL: "The password must not contain your email name.",
  PASSWORD_INCORRECT: "Current password is incorrect.",
  PASSWORD_REUSED: "Choose a password different from the current one.",
  PASSWORD_TOO_LONG: "This password is too long (maximum 72 bytes).",
  PASSWORD_TOO_SHORT: "Use at least 12 characters.",
  PASSWORD_TOO_SIMPLE: "Include both letters and numbers.",
  POSTAL_CODE: "Enter a valid 6-digit PIN code.",
  PRECISION: "Use at most 2 decimal places.",
  RANGE: "Value is outside the allowed range.",
  REQUIRED: "This field is required.",
  REQUIRED_FOR_CHANNEL: "Email is required when email is the preferred contact.",
  SUPPLIER_INACTIVE: "Choose an active supplier.",
  UNKNOWN_FIELD: "This field isn't part of the template.",
  WHOLE_NUMBER: "Use a whole number for this unit.",
};

export function toProblem(error: unknown): Problem {
  if (error && typeof error === "object" && "status" in error) {
    const e = error as FetchBaseQueryError;
    if (typeof e.status === "number") {
      const data = (e.data ?? {}) as Partial<Problem>;
      return { status: e.status, code: data.code, detail: data.detail, fieldErrors: data.fieldErrors };
    }
    return { status: 0, code: "NETWORK" };
  }
  if (error && typeof error === "object" && "message" in error) {
    return { status: 0, code: "NETWORK", detail: (error as SerializedError).message };
  }
  return { status: 0, code: "UNKNOWN" };
}

/** Codes whose server detail is more specific than the generic message (it includes amounts or statuses). */
const DETAIL_PREFERRED = new Set([
  "DISCOUNT_EXCEEDS_SUBTOTAL",
  "INSUFFICIENT_STOCK",
  "INVENTORY_ITEM_INACTIVE",
  "INVALID_TASK_TRANSITION",
  "INVALID_TRANSITION",
  "PAYMENT_EXCEEDS_BALANCE",
  "STAGE_DISABLED",
  "TASK_ALREADY_OPEN",
  "TASK_OPEN",
  "TASK_OUT_OF_SEQUENCE",
  "TOTAL_BELOW_PAID",
]);

/** A user-facing message for any API failure. */
export function errorMessage(error: unknown): string {
  const p = toProblem(error);
  if (p.code && DETAIL_PREFERRED.has(p.code) && p.detail) return p.detail;
  const byCode = p.code ? ERROR_MESSAGES[p.code] : undefined;
  if (byCode) return byCode;
  if (p.status === 0) return ERROR_MESSAGES.NETWORK!;
  if (p.status === 403) return ERROR_MESSAGES.FORBIDDEN!;
  if (p.status === 404) return ERROR_MESSAGES.NOT_FOUND!;
  if (p.status === 409) return ERROR_MESSAGES.DATA_CONFLICT!;
  if (p.status >= 500) return ERROR_MESSAGES.INTERNAL_ERROR!;
  return p.detail ?? ERROR_MESSAGES.UNKNOWN!;
}

/** Maps server field errors to messages keyed by field path (e.g. "address.postalCode"). */
export function fieldErrors(error: unknown): Record<string, string> {
  const result: Record<string, string> = {};
  for (const fe of toProblem(error).fieldErrors ?? []) {
    if (!result[fe.field]) result[fe.field] = VALIDATION_MESSAGES[fe.code] ?? fe.message;
  }
  return result;
}

export function isConflict(error: unknown): boolean {
  return toProblem(error).status === 409;
}

/** Server-written problem list (for example every missing price when confirming an order). */
export function problemList(error: unknown): string[] {
  const p = toProblem(error);
  if (p.code !== "ORDER_INCOMPLETE" && p.code !== "ITEM_INCOMPLETE" && p.code !== "VALIDATION_FAILED") return [];
  return (p.fieldErrors ?? []).map((fe) => (p.code === "VALIDATION_FAILED" ? (VALIDATION_MESSAGES[fe.code] ?? fe.message) : fe.message));
}
