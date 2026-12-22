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
  | "PAYMENT_MANAGE";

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
