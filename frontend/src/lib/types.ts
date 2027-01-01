export type Permission =
  | "DASHBOARD_VIEW"
  | "CUSTOMER_VIEW"
  | "CUSTOMER_MANAGE"
  | "MEASUREMENT_VIEW"
  | "MEASUREMENT_MANAGE"
  | "CATALOGUE_MANAGE"
  | "STAFF_VIEW"
  | "STAFF_MANAGE"
  | "ROLE_MANAGE"
  | "AUDIT_VIEW"
  | "ORDER_VIEW"
  | "ORDER_MANAGE"
  | "ORDER_CANCEL"
  | "PRODUCTION_UPDATE"
  | "PAYMENT_MANAGE"
  | "PRODUCTION_VIEW"
  | "PRODUCTION_MANAGE"
  | "PRODUCTION_OWN_WORK"
  | "INVENTORY_VIEW"
  | "INVENTORY_MANAGE";

export type RoleCode = "OWNER" | "MANAGER" | "DESIGNER" | "TAILOR" | (string & {});

export interface Me {
  id: number;
  email: string;
  fullName: string;
  role: RoleCode;
  mustChangePassword: boolean;
  permissions: Permission[];
}

export interface PageResponse<T> {
  items: T[];
  page: number;
  size: number;
  totalItems: number;
  totalPages: number;
}

export interface FieldError {
  field: string;
  code: string;
  message: string;
}

export interface Problem {
  status: number;
  code?: string;
  detail?: string;
  fieldErrors?: FieldError[];
}

export type CustomerSource = "WALK_IN" | "ONLINE" | "REFERRAL" | "SOCIAL_MEDIA" | "OTHER";
export type ContactChannel = "PHONE" | "WHATSAPP" | "SMS" | "EMAIL" | "NONE";
export type StatusFilter = "ACTIVE" | "INACTIVE" | "ALL";

export interface CustomerSummary {
  id: number;
  customerCode: string;
  fullName: string;
  mobile: string;
  email?: string;
  source: CustomerSource;
  active: boolean;
  createdAt: string;
  /** Present only for users who may see orders. */
  orderCount?: number;
  lastOrderDate?: string;
  balanceDue?: number;
}

export interface Address {
  id: number;
  label: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  postalCode: string;
  defaultAddress: boolean;
  rowVersion: number;
}

export interface Customer {
  id: number;
  customerCode: string;
  fullName: string;
  mobile: string;
  alternateMobile?: string;
  email?: string;
  preferredLanguage?: "EN" | "TE";
  preferredContactChannel?: ContactChannel;
  source: CustomerSource;
  notes?: string;
  marketingConsent: boolean;
  consentUpdatedAt?: string;
  active: boolean;
  deactivatedAt?: string;
  deactivationReason?: string;
  createdAt: string;
  updatedAt: string;
  rowVersion: number;
  addresses: Address[];
  measurementProfileCount: number;
  orderCount?: number;
}

export interface AddressInput {
  label: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  postalCode: string;
  defaultAddress: boolean;
  rowVersion?: number;
}

export interface CustomerInput {
  fullName: string;
  mobile: string;
  alternateMobile?: string;
  email?: string;
  preferredLanguage?: "EN" | "TE";
  preferredContactChannel?: ContactChannel;
  source: CustomerSource;
  notes?: string;
  marketingConsent: boolean;
  address?: AddressInput;
  rowVersion?: number;
}

export interface AuditEvent {
  id: number;
  occurredAt: string;
  actorId?: number;
  actorName: string;
  action: string;
  entityType: string;
  entityId: string;
  customerId?: number;
  summary: string;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
}

export type DataType = "LENGTH" | "NUMBER" | "TEXT" | "BOOLEAN" | "CHOICE";
export type LengthUnit = "IN" | "CM";

export interface GarmentType {
  id: number;
  code: string;
  name: string;
  active: boolean;
  displayOrder: number;
  rowVersion: number;
}

export interface Choice {
  value: string;
  label: string;
}

export interface TemplateField {
  id?: number;
  fieldKey: string;
  label: string;
  dataType: DataType;
  required: boolean;
  displayOrder: number;
  minValue?: number;
  maxValue?: number;
  choices?: Choice[];
  active: boolean;
}

export interface Template {
  templateId: number;
  garmentType: GarmentType;
  revision: number;
  updatedAt: string;
  rowVersion: number;
  fields: TemplateField[];
}

export interface VersionSummary {
  versionNo: number;
  effectiveDate: string;
  unit: LengthUnit;
  templateRevision: number;
  capturedByName: string;
  createdAt: string;
}

export interface MeasurementValue {
  fieldKey: string;
  label: string;
  dataType: DataType;
  displayOrder: number;
  numberValue?: number;
  unit?: LengthUnit;
  normalizedCm?: number;
  textValue?: string;
  booleanValue?: boolean;
}

export interface MeasurementVersion {
  profileId: number;
  versionNo: number;
  effectiveDate: string;
  unit: LengthUnit;
  templateRevision: number;
  notes?: string;
  capturedByName: string;
  createdAt: string;
  values: MeasurementValue[];
}

export interface MeasurementProfile {
  id: number;
  customerId: number;
  garmentTypeId: number;
  garmentTypeCode: string;
  garmentTypeName: string;
  label: string;
  fitContext?: string;
  active: boolean;
  latestVersionNo: number;
  latestVersion?: VersionSummary;
  updatedAt: string;
  rowVersion: number;
}

export interface ProfileDetail {
  profile: MeasurementProfile;
  customerCode: string;
  customerName: string;
  customerActive: boolean;
  versions: VersionSummary[];
  latest?: MeasurementVersion;
}

export interface CompareRow {
  fieldKey: string;
  label: string;
  dataType: DataType;
  from?: MeasurementValue;
  to?: MeasurementValue;
  changed: boolean;
  deltaCm?: number;
}

export interface CompareResponse {
  profileId: number;
  from: VersionSummary;
  to: VersionSummary;
  rows: CompareRow[];
}

export type MeasurementInputValue = number | string | boolean;

export interface CreateVersionInput {
  basedOnVersionNo: number;
  unit: LengthUnit;
  effectiveDate: string;
  notes?: string;
  values: Record<string, MeasurementInputValue>;
}

export interface Staff {
  id: number;
  email: string;
  fullName: string;
  phone?: string;
  role: RoleCode;
  active: boolean;
  mustChangePassword: boolean;
  lastLoginAt?: string;
  createdAt: string;
  rowVersion: number;
}

export interface RoleInfo {
  code: RoleCode;
  name: string;
  systemLocked: boolean;
  permissions: Permission[];
}

export interface PermissionDef {
  code: Permission;
  module: string;
  ownerOnly: boolean;
}

export interface RoleMatrix {
  roles: RoleInfo[];
  permissions: PermissionDef[];
}

export interface DashboardSummary {
  lowStockItems?: number;
  activeCustomers?: number;
  newCustomersLast30Days?: number;
  measurementVersionsLast30Days?: number;
  recentCustomers?: { id: number; customerCode: string; fullName: string; mobile: string; createdAt: string }[];
  recentMeasurements?: {
    profileId: number;
    profileLabel: string;
    versionNo: number;
    customerId: number;
    customerName: string;
    garmentTypeName: string;
    capturedByName: string;
    createdAt: string;
  }[];
  orders?: {
    activeOrders: number;
    draftOrders: number;
    dueNext7Days: number;
    overdueOrders: number;
    overdueGarments: number;
    garmentsReady: number;
    balanceDue: number;
  };
  recentOrders?: {
    id: number;
    orderNumber: string;
    customerName: string;
    status: OrderStatus;
    promisedDate?: string;
    createdAt: string;
  }[];
  /** Present for users who may see production. */
  production?: {
    garmentsByStage: { stage: ItemStatus; count: number }[];
    openTasks: number;
    unassignedTasks: number;
    overdueTasks: number;
    trialsToday: number;
    trialsNext7Days: number;
  };
  /** Present for users who take tailoring work. */
  myWork?: { open: number; inProgress: number; dueToday: number; overdue: number };
}

// ---- Orders ----

export type OrderChannel = "WALK_IN" | "ONLINE";
export type OrderPriority = "NORMAL" | "HIGH" | "URGENT";
export type OrderStatus = "DRAFT" | "CONFIRMED" | "IN_PROGRESS" | "READY" | "DELIVERED" | "CANCELLED";
export type ItemStatus =
  | "DRAFT"
  | "RECEIVED"
  | "CUTTING"
  | "STITCHING"
  | "EMBROIDERY"
  | "TRIAL"
  | "ALTERATION"
  | "QUALITY_CHECK"
  | "READY"
  | "DELIVERED"
  | "CANCELLED";
export type SnapshotSource = "PROFILE_VERSION" | "ORDER_ONLY";
export type PaymentMethod = "CASH" | "UPI" | "CARD" | "BANK_TRANSFER";
export type PaymentType = "ADVANCE" | "PARTIAL" | "FINAL";
export type PaymentStatus = "UNPAID" | "PARTIALLY_PAID" | "PAID";

export interface Design {
  style?: string;
  fabric?: string;
  colour?: string;
  neckline?: string;
  sleeve?: string;
  lining?: string;
  embellishment?: string;
  instructions?: string;
}

export interface MeasurementInput {
  source: SnapshotSource;
  profileId?: number;
  versionNo?: number;
  unit?: LengthUnit;
  values?: Record<string, MeasurementInputValue>;
  notes?: string;
}

export interface OrderItemInput {
  garmentTypeId: number;
  quantity: number;
  unitPrice?: number;
  dueDate?: string;
  design?: Design;
  measurementsNotRequired: boolean;
  measurement?: MeasurementInput;
}

export interface PaymentInput {
  amount: number;
  method: PaymentMethod;
  reference?: string;
  notes?: string;
}

export interface CreateOrderInput {
  customerId: number;
  channel: OrderChannel;
  priority: OrderPriority;
  orderDate?: string;
  promisedDate?: string;
  notes?: string;
  discountAmount?: number;
  items: OrderItemInput[];
  confirm: boolean;
  advancePayment?: PaymentInput;
}

export interface UpdateOrderInput {
  channel: OrderChannel;
  priority: OrderPriority;
  orderDate: string;
  promisedDate?: string;
  notes?: string;
  discountAmount?: number;
  rowVersion: number;
}

export interface SnapshotSummary {
  id: number;
  source: SnapshotSource;
  profileId?: number;
  profileLabel?: string;
  versionNo?: number;
  /** Set when the source profile has a newer version than the one copied. */
  profileLatestVersionNo?: number;
  unit: LengthUnit;
  templateRevision: number;
  capturedByName: string;
  createdAt: string;
  valueCount: number;
}

export interface OrderItem {
  id: number;
  itemNo: number;
  garmentCode: string;
  garmentTypeId: number;
  garmentTypeName: string;
  quantity: number;
  unitPrice?: number;
  lineTotal: number;
  dueDate?: string;
  status: ItemStatus;
  statusChangedAt?: string;
  nextStatuses: ItemStatus[];
  measurementsNotRequired: boolean;
  measurementsEditable: boolean;
  measurement?: SnapshotSummary;
  design: Design;
  cancellationReason?: string;
  attachmentCount: number;
  overdue: boolean;
  rowVersion: number;
}

export interface OrderPayment {
  id: number;
  type: PaymentType;
  amount: number;
  method: PaymentMethod;
  reference?: string;
  notes?: string;
  receivedAt: string;
  recordedByName: string;
}

export interface OrderAttachment {
  id: number;
  itemId?: number;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  caption?: string;
  uploadedByName: string;
  uploadedAt: string;
}

export interface CustomerRef {
  id: number;
  customerCode: string;
  fullName: string;
  mobile: string;
  active: boolean;
}

/** A customer file, or a measurement reference image. */
export interface CustomerFile {
  id: number;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  caption?: string;
  uploadedByName: string;
  uploadedAt: string;
}

export interface CustomerPayment {
  id: number;
  orderId: number;
  orderNumber: string;
  orderStatus: OrderStatus;
  type: PaymentType;
  amount: number;
  method: PaymentMethod;
  reference?: string;
  receivedAt: string;
  recordedByName: string;
}

export interface CustomerPayments {
  billedAmount: number;
  paidAmount: number;
  balanceDue: number;
  payments: PageResponse<CustomerPayment>;
}

export interface PastDesign {
  orderId: number;
  itemId: number;
  orderNumber: string;
  garmentCode: string;
  garmentTypeName: string;
  orderDate: string;
  status: ItemStatus;
  design: Design;
  fileCount: number;
}

export interface DesignPreferences {
  preferences: { attribute: keyof Design; values: { value: string; count: number }[] }[];
  designs: PastDesign[];
}

export interface Order {
  id: number;
  orderNumber: string;
  customer: CustomerRef;
  channel: OrderChannel;
  status: OrderStatus;
  priority: OrderPriority;
  orderDate: string;
  promisedDate?: string;
  notes?: string;
  subtotal: number;
  discountAmount: number;
  totalAmount: number;
  paidAmount: number;
  balanceDue: number;
  paymentStatus: PaymentStatus;
  confirmedAt?: string;
  cancelledAt?: string;
  cancellationReason?: string;
  overdue: boolean;
  createdAt: string;
  updatedAt: string;
  rowVersion: number;
  items: OrderItem[];
  payments: OrderPayment[];
  attachments: OrderAttachment[];
}

export interface OrderSummary {
  id: number;
  orderNumber: string;
  customerId: number;
  customerCode: string;
  customerName: string;
  customerMobile: string;
  channel: OrderChannel;
  status: OrderStatus;
  priority: OrderPriority;
  orderDate: string;
  promisedDate?: string;
  garmentCount: number;
  deliveredCount: number;
  totalAmount: number;
  paidAmount: number;
  balanceDue: number;
  overdue: boolean;
  createdAt: string;
}

export interface StatusChange {
  fromStatus?: ItemStatus;
  toStatus: ItemStatus;
  note?: string;
  changedByName: string;
  changedAt: string;
}

export interface ItemDetail {
  order: {
    id: number;
    orderNumber: string;
    status: OrderStatus;
    priority: OrderPriority;
    orderDate: string;
    promisedDate?: string;
    notes?: string;
    customer: CustomerRef;
  };
  item: OrderItem;
  measurement?: { summary: SnapshotSummary; notes?: string; values: MeasurementValue[] };
  previousMeasurements: SnapshotSummary[];
  history: StatusChange[];
  attachments: OrderAttachment[];
}

export interface OrderListParams {
  q?: string;
  status?: OrderStatus | "OPEN" | "";
  channel?: OrderChannel | "";
  priority?: OrderPriority | "";
  customerId?: number;
  dueFrom?: string;
  dueTo?: string;
  overdue?: boolean;
  page?: number;
  size?: number;
  sort?: string;
}

// ---- Production ----

export type TaskType = "CUTTING" | "STITCHING" | "EMBROIDERY" | "ALTERATION" | "FINISHING";
export type TaskStatus = "PENDING" | "IN_PROGRESS" | "ON_HOLD" | "DONE" | "CANCELLED";
export type TaskEventType = "CREATED" | "ASSIGNED" | "UNASSIGNED" | "STATUS_CHANGED" | "UPDATED";
export type TrialStatus = "SCHEDULED" | "COMPLETED" | "CANCELLED";
export type TrialOutcome = "APPROVED" | "ALTERATION_NEEDED";
export type AlterationSource = "TRIAL" | "QUALITY_CHECK" | "REQUEST";
export type AlterationStatus = "OPEN" | "DONE" | "CANCELLED";
export type QcResult = "PASS" | "FAIL";
export type WorkView = "OPEN" | "TODAY" | "OVERDUE" | "COMPLETED";

export interface GarmentRef {
  orderId: number;
  orderNumber: string;
  itemId: number;
  garmentCode: string;
  garmentTypeId: number;
  garmentTypeName: string;
  quantity: number;
  status: ItemStatus;
  dueDate?: string;
  priority: OrderPriority;
  overdue: boolean;
  customerId: number;
  customerCode: string;
  /** Only for users who may see customers. */
  customerName?: string;
}

export interface ProductionTask {
  id: number;
  type: TaskType;
  status: TaskStatus;
  assigneeId?: number;
  assigneeName?: string;
  assignedAt?: string;
  dueDate?: string;
  overdue: boolean;
  instructions?: string;
  alterationId?: number;
  startedAt?: string;
  completedAt?: string;
  createdByName: string;
  createdAt: string;
  nextStatuses: TaskStatus[];
  rowVersion: number;
  garment: GarmentRef;
}

export interface TaskEvent {
  id: number;
  taskId: number;
  taskType: TaskType;
  type: TaskEventType;
  fromStatus?: TaskStatus;
  toStatus?: TaskStatus;
  fromAssigneeName?: string;
  toAssigneeName?: string;
  note?: string;
  actorName: string;
  occurredAt: string;
}

export interface Trial {
  id: number;
  trialNo: number;
  scheduledAt: string;
  status: TrialStatus;
  outcome?: TrialOutcome;
  feedback?: string;
  notes?: string;
  alterationId?: number;
  recordedByName?: string;
  recordedAt?: string;
  cancellationReason?: string;
  createdByName: string;
  createdAt: string;
  rowVersion: number;
  garment: GarmentRef;
}

export interface Alteration {
  id: number;
  alterationNo: number;
  source: AlterationSource;
  trialId?: number;
  qualityCheckId?: number;
  reason: string;
  instructions?: string;
  dueDate?: string;
  status: AlterationStatus;
  createdByName: string;
  createdAt: string;
  closedAt?: string;
  closedByName?: string;
  taskId?: number;
  assigneeName?: string;
  taskStatus?: TaskStatus;
}

export interface ChecklistItem {
  label: string;
  passed: boolean;
}

export interface QualityCheck {
  id: number;
  checkNo: number;
  result: QcResult;
  checklist: ChecklistItem[];
  defects?: string;
  notes?: string;
  reviewerName: string;
  checkedAt: string;
}

export interface GarmentProduction {
  tasks: ProductionTask[];
  events: TaskEvent[];
  trials: Trial[];
  alterations: Alteration[];
  qualityChecks: QualityCheck[];
  plannableTypes: TaskType[];
}

export interface ProductionStage {
  code: ItemStatus;
  optional: boolean;
  enabled: boolean;
  displayOrder: number;
  updatedAt: string;
  rowVersion: number;
}

export interface BoardCard {
  garment: GarmentRef;
  statusChangedAt?: string;
  nextStatuses: ItemStatus[];
  itemRowVersion: number;
  openTasks: { id: number; type: TaskType; status: TaskStatus; assigneeName?: string }[];
  nextTrialAt?: string;
}

export interface ProductionBoard {
  columns: { stage: ItemStatus; count: number; cards: BoardCard[] }[];
  total: number;
  truncated: boolean;
}

export interface BoardParams {
  garmentTypeId?: number;
  priority?: OrderPriority | "";
  assigneeId?: number;
  overdue?: boolean;
  dueBy?: string;
  q?: string;
}

export interface TaskListParams {
  status?: TaskStatus | "OPEN" | "ALL" | "";
  type?: TaskType | "";
  assigneeId?: number;
  unassigned?: boolean;
  overdue?: boolean;
  itemId?: number;
  page?: number;
  size?: number;
}

export interface Workload {
  staffId: number;
  fullName: string;
  role: RoleCode;
  open: number;
  pending: number;
  inProgress: number;
  onHold: number;
  overdue: number;
  dueToday: number;
  completedLast7Days: number;
  averageHoursToComplete?: number;
}

export interface WorkloadDetail {
  summary: Workload;
  openTasks: ProductionTask[];
  recentlyCompleted: ProductionTask[];
}

export interface JobDetail {
  task: ProductionTask;
  design: Design;
  measurementsNotRequired: boolean;
  measurement?: { unit: LengthUnit; notes?: string; values: MeasurementValue[] };
  references: OrderAttachment[];
  alteration?: Alteration;
  history: TaskEvent[];
}

export interface AlterationPlan {
  instructions?: string;
  dueDate?: string;
  assigneeId?: number;
}

// ---- Inventory ----

export type InventoryCategory = "FABRIC" | "ACCESSORY";
export type InventoryUnit = "METRE" | "GRAM" | "PIECE" | "ROLL" | "SPOOL" | "PACKET";
export type StockMovementType = "RECEIPT" | "CONSUMPTION" | "ADJUSTMENT";

export interface Supplier {
  id: number;
  name: string;
  contactName?: string;
  mobile?: string;
  email?: string;
  address?: string;
  notes?: string;
  active: boolean;
  rowVersion: number;
}

export interface SupplierInput {
  name: string;
  contactName?: string;
  mobile?: string;
  email?: string;
  address?: string;
  notes?: string;
  active?: boolean;
  rowVersion?: number;
}

export interface InventoryItem {
  id: number;
  sku: string;
  name: string;
  category: InventoryCategory;
  unit: InventoryUnit;
  reorderLevel: number;
  stockQuantity: number;
  lowStock: boolean;
  supplierId?: number;
  supplierName?: string;
  notes?: string;
  active: boolean;
  updatedAt: string;
  rowVersion: number;
}

export interface InventoryItemInput {
  sku: string;
  name: string;
  category: InventoryCategory;
  unit: InventoryUnit;
  reorderLevel: number;
  supplierId?: number;
  notes?: string;
  active?: boolean;
  rowVersion?: number;
}

export interface InventoryItemParams {
  q?: string;
  category?: InventoryCategory | "";
  status?: StatusFilter;
  lowStock?: boolean;
  page?: number;
  size?: number;
}

export interface StockMovement {
  id: number;
  type: StockMovementType;
  quantity: number;
  balanceAfter: number;
  unitCost?: number;
  receiptId?: number;
  supplierName?: string;
  billNumber?: string;
  garmentCode?: string;
  orderId?: number;
  orderItemId?: number;
  reason?: string;
  actorName: string;
  occurredAt: string;
}

export interface PurchaseReceipt {
  id: number;
  supplierId: number;
  supplierName: string;
  billNumber?: string;
  receivedDate: string;
  notes?: string;
  totalCost: number;
  createdByName: string;
  createdAt: string;
  lines: { itemId: number; sku: string; itemName: string; unit: InventoryUnit; quantity: number; unitCost?: number }[];
}

export interface PurchaseReceiptInput {
  supplierId: number;
  billNumber?: string;
  receivedDate: string;
  notes?: string;
  lines: { itemId: number; quantity: number; unitCost?: number }[];
}

// ---- Notifications ----

export interface AppNotification {
  key: string;
  type:
    | "TASK_OVERDUE"
    | "TASK_ASSIGNED"
    | "GARMENT_OVERDUE"
    | "GARMENT_DUE_SOON"
    | "WORK_DELAYED"
    | "TRIAL_DUE"
    | "GARMENT_READY"
    | "PAYMENT_PENDING"
    | "LOW_STOCK";
  severity: "DANGER" | "WARNING" | "INFO";
  title: string;
  message: string;
  href: string;
  read: boolean;
}

export interface NotificationFeed {
  items: AppNotification[];
  unreadCount: number;
}

