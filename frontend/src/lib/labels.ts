import type {
  AlterationSource,
  AlterationStatus,
  ContactChannel,
  CustomerSource,
  DataType,
  InventoryCategory,
  InventoryUnit,
  ItemStatus,
  OrderChannel,
  OrderPriority,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  PaymentType,
  Permission,
  QcResult,
  StockMovementType,
  TaskEventType,
  TaskStatus,
  TaskType,
  TrialOutcome,
  TrialStatus,
} from "./types";

/** Display labels for API enum values and codes. */

export const SOURCE_LABELS: Record<CustomerSource, string> = {
  WALK_IN: "Walk-in",
  ONLINE: "Online",
  REFERRAL: "Referral",
  SOCIAL_MEDIA: "Social media",
  OTHER: "Other",
};

export const CHANNEL_LABELS: Record<ContactChannel, string> = {
  PHONE: "Phone call",
  WHATSAPP: "WhatsApp",
  SMS: "SMS",
  EMAIL: "Email",
  NONE: "Do not contact",
};

export const DATA_TYPE_LABELS: Record<DataType, string> = {
  LENGTH: "Length",
  NUMBER: "Number",
  CHOICE: "Choice list",
  BOOLEAN: "Yes / No",
  TEXT: "Text",
};

export const CUSTOMER_LANGUAGE_LABELS: Record<"EN" | "TE", string> = {
  EN: "English",
  TE: "Telugu",
};

export const CUSTOMER_SORT_LABELS: Record<string, string> = {
  fullName: "Name (A–Z)",
  createdAt: "Newest first",
  customerCode: "Customer code",
  updatedAt: "Recently updated",
};

export const ROLE_LABELS: Record<string, string> = {
  OWNER: "Owner",
  MANAGER: "Manager",
  DESIGNER: "Designer",
  TAILOR: "Tailor",
};

export const MODULE_LABELS: Record<string, string> = {
  DASHBOARD: "Dashboard",
  CUSTOMERS: "Customers",
  MEASUREMENTS: "Measurements",
  ORDERS: "Orders",
  PRODUCTION: "Production",
  BILLING: "Billing",
  INVENTORY: "Inventory",
  CONFIGURATION: "Configuration",
  ADMINISTRATION: "Administration",
};

export const PERMISSION_LABELS: Record<Permission, string> = {
  DASHBOARD_VIEW: "View dashboard",
  CUSTOMER_VIEW: "View customers",
  CUSTOMER_MANAGE: "Create & edit customers",
  MEASUREMENT_VIEW: "View measurements",
  MEASUREMENT_MANAGE: "Record measurements",
  CATALOGUE_MANAGE: "Manage garment templates",
  STAFF_VIEW: "View staff",
  STAFF_MANAGE: "Manage staff accounts",
  ROLE_MANAGE: "Manage role permissions",
  AUDIT_VIEW: "View audit log",
  ORDER_VIEW: "View orders",
  ORDER_MANAGE: "Create & edit orders",
  ORDER_CANCEL: "Cancel & reopen orders",
  PRODUCTION_UPDATE: "Update garment status",
  PAYMENT_MANAGE: "Record payments",
  PRODUCTION_VIEW: "View production board & workloads",
  PRODUCTION_MANAGE: "Plan production: tasks, trials, alterations, quality checks",
  PRODUCTION_OWN_WORK: "Take tailoring work (My work)",
  INVENTORY_VIEW: "View inventory & suppliers",
  INVENTORY_MANAGE: "Manage stock, suppliers & purchases",
};

export const INVENTORY_CATEGORY_LABELS: Record<InventoryCategory, string> = {
  FABRIC: "Fabric",
  ACCESSORY: "Accessory",
};

export const UNIT_LABELS: Record<InventoryUnit, string> = {
  METRE: "Metres",
  GRAM: "Grams",
  PIECE: "Pieces",
  ROLL: "Rolls",
  SPOOL: "Spools",
  PACKET: "Packets",
};

export const UNIT_SYMBOLS: Record<InventoryUnit, string> = {
  METRE: "m",
  GRAM: "g",
  PIECE: "pc",
  ROLL: "roll",
  SPOOL: "spool",
  PACKET: "pkt",
};

export const MOVEMENT_LABELS: Record<StockMovementType, string> = {
  RECEIPT: "Received",
  CONSUMPTION: "Used",
  ADJUSTMENT: "Adjusted",
};


export const ENTITY_LABELS: Record<string, string> = {
  CUSTOMER: "Customer",
  CUSTOMER_ADDRESS: "Customer address",
  MEASUREMENT_PROFILE: "Measurement profile",
  ORDER: "Order",
  GARMENT_TYPE: "Garment type",
  MEASUREMENT_TEMPLATE: "Measurement template",
  PRODUCTION_STAGE: "Production stage",
  INVENTORY_ITEM: "Stock item",
  SUPPLIER: "Supplier",
  PURCHASE_RECEIPT: "Purchase receipt",
  STAFF: "Staff",
  ROLE: "Role",
};

export const AUDIT_ACTION_LABELS: Record<string, string> = {
  AUTH_LOGIN: "Signed in",
  CUSTOMER_CREATED: "Customer created",
  CUSTOMER_UPDATED: "Customer updated",
  CUSTOMER_DEACTIVATED: "Customer deactivated",
  CUSTOMER_REACTIVATED: "Customer reactivated",
  CUSTOMER_ADDRESS_ADDED: "Address added",
  CUSTOMER_ADDRESS_UPDATED: "Address updated",
  CUSTOMER_ADDRESS_DELETED: "Address removed",
  MEASUREMENT_PROFILE_CREATED: "Measurement profile created",
  MEASUREMENT_PROFILE_UPDATED: "Measurement profile updated",
  MEASUREMENT_VERSION_CREATED: "Measurements recorded",
  GARMENT_TYPE_CREATED: "Garment type created",
  GARMENT_TYPE_UPDATED: "Garment type updated",
  TEMPLATE_UPDATED: "Template updated",
  STAFF_BOOTSTRAPPED: "Owner account created",
  STAFF_CREATED: "Staff account created",
  STAFF_UPDATED: "Staff account updated",
  STAFF_DEACTIVATED: "Staff account deactivated",
  STAFF_ROLE_CHANGED: "Staff role changed",
  STAFF_PASSWORD_CHANGED: "Password changed",
  STAFF_PASSWORD_RESET: "Password reset",
  STAFF_PASSWORD_SELF_RESET: "Password reset by email",
  CUSTOMER_ATTACHMENT_ADDED: "Customer file added",
  CUSTOMER_ATTACHMENT_REMOVED: "Customer file removed",
  MEASUREMENT_IMAGE_ADDED: "Measurement image added",
  MEASUREMENT_IMAGE_REMOVED: "Measurement image removed",
  ROLE_PERMISSIONS_CHANGED: "Role permissions changed",
  ORDER_CREATED: "Order created",
  ORDER_UPDATED: "Order updated",
  ORDER_CONFIRMED: "Order confirmed",
  ORDER_CANCELLED: "Order cancelled",
  ORDER_REOPENED: "Order reopened",
  ORDER_ITEM_ADDED: "Garment added",
  ORDER_ITEM_UPDATED: "Garment updated",
  ORDER_ITEM_REMOVED: "Garment removed",
  ORDER_ITEM_CANCELLED: "Garment cancelled",
  ORDER_ITEM_STATUS_CHANGED: "Garment status changed",
  ORDER_MEASUREMENTS_CAPTURED: "Order measurements saved",
  ORDER_ATTACHMENT_ADDED: "File attached",
  ORDER_ATTACHMENT_REMOVED: "File removed",
  PAYMENT_RECORDED: "Payment recorded",
  PRODUCTION_TASK_CREATED: "Production task created",
  PRODUCTION_TASK_UPDATED: "Production task updated",
  PRODUCTION_TASK_ASSIGNED: "Production task assigned",
  PRODUCTION_TASK_STATUS_CHANGED: "Production task updated",
  TRIAL_SCHEDULED: "Trial scheduled",
  TRIAL_RESCHEDULED: "Trial rescheduled",
  TRIAL_CANCELLED: "Trial cancelled",
  TRIAL_RESULT_RECORDED: "Trial result recorded",
  ALTERATION_CREATED: "Alteration requested",
  QUALITY_CHECK_RECORDED: "Quality check recorded",
  PRODUCTION_STAGE_UPDATED: "Production stage changed",
  INVENTORY_ITEM_CREATED: "Stock item added",
  INVENTORY_ITEM_UPDATED: "Stock item updated",
  SUPPLIER_CREATED: "Supplier added",
  SUPPLIER_UPDATED: "Supplier updated",
  STOCK_RECEIVED: "Stock received",
  STOCK_CONSUMED: "Stock used",
  STOCK_ADJUSTED: "Stock adjusted",
};

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  DRAFT: "Draft",
  CONFIRMED: "Confirmed",
  IN_PROGRESS: "In production",
  READY: "Ready for delivery",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};

export const ITEM_STATUS_LABELS: Record<ItemStatus, string> = {
  DRAFT: "Draft",
  RECEIVED: "Received",
  CUTTING: "Cutting",
  STITCHING: "Stitching",
  EMBROIDERY: "Embroidery / external work",
  TRIAL: "Trial",
  ALTERATION: "Alteration",
  QUALITY_CHECK: "Quality check",
  READY: "Ready",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};

/** Verb shown on buttons that move a garment to the status. */
export const ITEM_ACTION_LABELS: Partial<Record<ItemStatus, string>> = {
  CUTTING: "Start cutting",
  STITCHING: "Start stitching",
  EMBROIDERY: "Send for embroidery",
  TRIAL: "Send for trial",
  ALTERATION: "Needs alteration",
  QUALITY_CHECK: "Quality check",
  READY: "Mark ready",
  DELIVERED: "Mark delivered",
};

export const ORDER_CHANNEL_LABELS: Record<OrderChannel, string> = {
  WALK_IN: "Walk-in",
  ONLINE: "Online",
};

export const PRIORITY_LABELS: Record<OrderPriority, string> = {
  NORMAL: "Normal",
  HIGH: "High",
  URGENT: "Urgent",
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  CASH: "Cash",
  UPI: "UPI",
  CARD: "Card",
  BANK_TRANSFER: "Bank transfer",
};

export const PAYMENT_TYPE_LABELS: Record<PaymentType, string> = {
  ADVANCE: "Advance",
  PARTIAL: "Part payment",
  FINAL: "Final payment",
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  UNPAID: "Unpaid",
  PARTIALLY_PAID: "Partly paid",
  PAID: "Paid",
};

export const DESIGN_FIELD_LABELS = {
  style: "Style",
  fabric: "Fabric",
  colour: "Colour",
  neckline: "Neckline",
  sleeve: "Sleeve",
  lining: "Lining",
  embellishment: "Embellishment",
  instructions: "Instructions",
} as const;

// ---- Production ----

export const TASK_TYPE_LABELS: Record<TaskType, string> = {
  CUTTING: "Cutting",
  STITCHING: "Stitching",
  EMBROIDERY: "Embroidery / external work",
  ALTERATION: "Alteration",
  FINISHING: "Finishing",
};

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  PENDING: "Not started",
  IN_PROGRESS: "In progress",
  ON_HOLD: "On hold",
  DONE: "Done",
  CANCELLED: "Cancelled",
};

/** Verb shown on buttons that move a task to the status. */
export const TASK_ACTION_LABELS: Record<TaskStatus, string> = {
  PENDING: "Not started",
  IN_PROGRESS: "Start work",
  ON_HOLD: "Put on hold",
  DONE: "Mark done",
  CANCELLED: "Cancel task",
};

export const TASK_EVENT_LABELS: Record<TaskEventType, string> = {
  CREATED: "Created",
  ASSIGNED: "Assigned",
  UNASSIGNED: "Unassigned",
  STATUS_CHANGED: "Status changed",
  UPDATED: "Updated",
};

export const TRIAL_STATUS_LABELS: Record<TrialStatus, string> = {
  SCHEDULED: "Scheduled",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

export const TRIAL_OUTCOME_LABELS: Record<TrialOutcome, string> = {
  APPROVED: "Approved by customer",
  ALTERATION_NEEDED: "Alteration needed",
};

export const ALTERATION_SOURCE_LABELS: Record<AlterationSource, string> = {
  TRIAL: "From trial",
  QUALITY_CHECK: "From quality check",
  REQUEST: "Requested",
};

export const ALTERATION_STATUS_LABELS: Record<AlterationStatus, string> = {
  OPEN: "Open",
  DONE: "Done",
  CANCELLED: "Cancelled",
};

export const QC_RESULT_LABELS: Record<QcResult, string> = {
  PASS: "Passed",
  FAIL: "Failed",
};

/** Default inspection checklist; the reviewer can untick items or add notes. */
export const DEFAULT_QC_CHECKLIST = [
  "Measurements match the job card",
  "Design details as ordered",
  "Seams, hems and finishing are neat",
  "No loose threads, stains or marks",
  "Pressed and ready to hand over",
];
