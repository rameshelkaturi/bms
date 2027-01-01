import {
  createApi,
  fetchBaseQuery,
  type BaseQueryFn,
  type FetchArgs,
  type FetchBaseQueryError,
} from "@reduxjs/toolkit/query/react";
import type {
  AddressInput,
  Address,
  AlterationPlan,
  AuditEvent,
  BoardParams,
  ChecklistItem,
  CompareResponse,
  CreateVersionInput,
  Customer,
  CustomerInput,
  CustomerFile,
  CustomerPayments,
  CustomerSource,
  CustomerSummary,
  DashboardSummary,
  Design,
  DesignPreferences,
  GarmentProduction,
  GarmentType,
  ItemDetail,
  ItemStatus,
  JobDetail,
  Me,
  MeasurementInput,
  MeasurementProfile,
  MeasurementVersion,
  Order,
  OrderAttachment,
  OrderItemInput,
  OrderListParams,
  OrderSummary,
  PageResponse,
  PaymentInput,
  Permission,
  ProductionBoard,
  ProductionStage,
  ProductionTask,
  ProfileDetail,
  InventoryItem,
  InventoryItemInput,
  InventoryItemParams,
  NotificationFeed,
  PurchaseReceipt,
  PurchaseReceiptInput,
  StockMovement,
  Supplier,
  SupplierInput,
  QcResult,
  RoleMatrix,
  Staff,
  StatusFilter,
  TaskListParams,
  TaskStatus,
  TaskType,
  Template,
  TemplateField,
  Trial,
  TrialOutcome,
  TrialStatus,
  CreateOrderInput,
  UpdateOrderInput,
  WorkView,
  Workload,
  WorkloadDetail,
} from "./types";

const CSRF_COOKIE = "XSRF-TOKEN";

function readCookie(name: string): string | undefined {
  if (typeof document === "undefined") return undefined;
  const match = document.cookie.split("; ").find((c) => c.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : undefined;
}

const rawBaseQuery = fetchBaseQuery({
  baseUrl: "/api/v1",
  credentials: "same-origin",
  prepareHeaders: (headers) => {
    const token = readCookie(CSRF_COOKIE);
    if (token) headers.set("X-XSRF-TOKEN", token);
    return headers;
  },
});

function problemCode(error: FetchBaseQueryError | undefined): string | undefined {
  const data = error && "data" in error ? (error.data as { code?: unknown } | undefined) : undefined;
  return typeof data?.code === "string" ? data.code : undefined;
}

/**
 * Ensures a CSRF token exists before state-changing calls, retries once if the token rotated,
 * and signals session expiry so the auth gate can redirect to login.
 */
const baseQuery: BaseQueryFn<string | FetchArgs, unknown, FetchBaseQueryError> = async (args, api, extra) => {
  const method = (typeof args === "string" ? "GET" : (args.method ?? "GET")).toUpperCase();
  const url = typeof args === "string" ? args : args.url;
  if (method !== "GET" && !readCookie(CSRF_COOKIE)) {
    await rawBaseQuery("/auth/csrf", api, extra);
  }
  let result = await rawBaseQuery(args, api, extra);
  if (result.error?.status === 403 && problemCode(result.error) === "CSRF_REJECTED") {
    await rawBaseQuery("/auth/csrf", api, extra);
    result = await rawBaseQuery(args, api, extra);
  }
  const isAuthCall = url.startsWith("/auth/");
  if (!isAuthCall && result.error?.status === 401) {
    api.dispatch(bmsApi.util.invalidateTags(["Me"]));
  }
  if (!isAuthCall && result.error?.status === 403 && problemCode(result.error) === "PASSWORD_CHANGE_REQUIRED") {
    api.dispatch(bmsApi.util.invalidateTags(["Me"]));
  }
  return result;
};

function clean<T extends Record<string, unknown>>(params: T): Record<string, string | number | boolean> {
  return Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ""),
  ) as Record<string, string | number | boolean>;
}

export const bmsApi = createApi({
  reducerPath: "api",
  baseQuery,
  tagTypes: [
    "Me",
    "Customer",
    "CustomerList",
    "CustomerFiles",
    "Activity",
    "Profile",
    "GarmentType",
    "Template",
    "Staff",
    "Roles",
    "Audit",
    "Dashboard",
    "Order",
    "OrderList",
    "OrderItem",
    "OrderTimeline",
    "Production",
    "Stages",
    "Inventory",
    "Notifications",
  ],
  refetchOnFocus: false,
  endpoints: (b) => ({
    // ---- Auth ----
    me: b.query<Me, void>({ query: () => "/auth/me", providesTags: ["Me"] }),
    login: b.mutation<Me, { email: string; password: string }>({
      query: (body) => ({ url: "/auth/login", method: "POST", body }),
    }),
    logout: b.mutation<void, void>({ query: () => ({ url: "/auth/logout", method: "POST" }) }),
    changePassword: b.mutation<void, { currentPassword: string; newPassword: string }>({
      query: (body) => ({ url: "/auth/password", method: "POST", body }),
      invalidatesTags: ["Me"],
    }),
    passwordResetAvailability: b.query<{ enabled: boolean }, void>({ query: () => "/auth/password-reset" }),
    requestPasswordReset: b.mutation<void, { email: string }>({
      query: (body) => ({ url: "/auth/password-reset/request", method: "POST", body }),
    }),
    confirmPasswordReset: b.mutation<void, { token: string; newPassword: string }>({
      query: (body) => ({ url: "/auth/password-reset/confirm", method: "POST", body }),
    }),

    // ---- Customer files, measurement images and Customer 360 history ----
    customerFiles: b.query<CustomerFile[], FileScope>({
      query: (scope) => filesPath(scope),
      providesTags: (_r, _e, scope) => [{ type: "CustomerFiles", id: filesPath(scope) }],
    }),
    uploadCustomerFile: b.mutation<CustomerFile, FileScope & { file: File; caption?: string }>({
      query: ({ file, caption, ...scope }) => {
        const form = new FormData();
        form.append("file", file);
        if (caption) form.append("caption", caption);
        return { url: filesPath(scope), method: "POST", body: form };
      },
      invalidatesTags: fileTags,
    }),
    deleteCustomerFile: b.mutation<void, FileScope & { fileId: number }>({
      query: ({ fileId, ...scope }) => ({ url: `${filesPath(scope)}/${fileId}`, method: "DELETE" }),
      invalidatesTags: fileTags,
    }),
    customerPayments: b.query<CustomerPayments, { customerId: number; page: number }>({
      query: ({ customerId, page }) => ({ url: `/customers/${customerId}/payments`, params: { page } }),
      providesTags: (_r, _e, { customerId }) => [{ type: "Customer", id: customerId }, "OrderList"],
    }),
    designPreferences: b.query<DesignPreferences, number>({
      query: (customerId) => `/customers/${customerId}/design-preferences`,
      providesTags: (_r, _e, customerId) => [{ type: "Customer", id: customerId }, "OrderList"],
    }),

    // ---- Dashboard ----
    dashboard: b.query<DashboardSummary, void>({ query: () => "/dashboard/summary", providesTags: ["Dashboard"] }),

    // ---- Customers ----
    customers: b.query<
      PageResponse<CustomerSummary>,
      { q?: string; status?: StatusFilter; source?: CustomerSource | ""; page?: number; size?: number; sort?: string }
    >({
      query: (p) => ({ url: "/customers", params: clean(p) }),
      providesTags: ["CustomerList"],
    }),
    mobileMatches: b.query<CustomerSummary[], string>({
      query: (mobile) => ({ url: "/customers/mobile-matches", params: { mobile } }),
      keepUnusedDataFor: 5,
    }),
    customer: b.query<Customer, number>({
      query: (id) => `/customers/${id}`,
      providesTags: (_r, _e, id) => [{ type: "Customer", id }],
    }),
    createCustomer: b.mutation<Customer, CustomerInput>({
      query: (body) => ({ url: "/customers", method: "POST", body }),
      invalidatesTags: ["CustomerList", "Dashboard"],
    }),
    updateCustomer: b.mutation<Customer, { id: number; body: CustomerInput }>({
      query: ({ id, body }) => ({ url: `/customers/${id}`, method: "PUT", body }),
      invalidatesTags: (_r, _e, { id }) => [{ type: "Customer", id }, "CustomerList", { type: "Activity", id }],
    }),
    setCustomerStatus: b.mutation<
      Customer,
      { id: number; active: boolean; reason?: string; rowVersion: number }
    >({
      query: ({ id, active, reason, rowVersion }) => ({
        url: `/customers/${id}/${active ? "reactivate" : "deactivate"}`,
        method: "POST",
        body: { reason, rowVersion },
      }),
      invalidatesTags: (_r, _e, { id }) => [{ type: "Customer", id }, "CustomerList", { type: "Activity", id }, "Dashboard"],
    }),
    saveAddress: b.mutation<Address, { customerId: number; addressId?: number; body: AddressInput }>({
      query: ({ customerId, addressId, body }) => ({
        url: addressId ? `/customers/${customerId}/addresses/${addressId}` : `/customers/${customerId}/addresses`,
        method: addressId ? "PUT" : "POST",
        body,
      }),
      invalidatesTags: (_r, _e, { customerId }) => [
        { type: "Customer", id: customerId },
        { type: "Activity", id: customerId },
      ],
    }),
    deleteAddress: b.mutation<void, { customerId: number; addressId: number }>({
      query: ({ customerId, addressId }) => ({ url: `/customers/${customerId}/addresses/${addressId}`, method: "DELETE" }),
      invalidatesTags: (_r, _e, { customerId }) => [
        { type: "Customer", id: customerId },
        { type: "Activity", id: customerId },
      ],
    }),
    customerActivity: b.query<PageResponse<AuditEvent>, { id: number; page: number }>({
      query: ({ id, page }) => ({ url: `/customers/${id}/activity`, params: { page, size: 20 } }),
      providesTags: (_r, _e, { id }) => [{ type: "Activity", id }],
    }),

    // ---- Catalogue ----
    garmentTypes: b.query<GarmentType[], { includeInactive?: boolean } | void>({
      query: (p) => ({ url: "/garment-types", params: clean({ includeInactive: p?.includeInactive }) }),
      providesTags: ["GarmentType"],
    }),
    createGarmentType: b.mutation<GarmentType, { code: string; name: string; displayOrder: number }>({
      query: (body) => ({ url: "/garment-types", method: "POST", body }),
      invalidatesTags: ["GarmentType"],
    }),
    updateGarmentType: b.mutation<
      GarmentType,
      { id: number; body: { name: string; displayOrder: number; active: boolean; rowVersion: number } }
    >({
      query: ({ id, body }) => ({ url: `/garment-types/${id}`, method: "PUT", body }),
      invalidatesTags: (_r, _e, { id }) => ["GarmentType", { type: "Template", id }],
    }),
    template: b.query<Template, { garmentTypeId: number; includeInactive?: boolean }>({
      query: ({ garmentTypeId, includeInactive }) => ({
        url: `/garment-types/${garmentTypeId}/template`,
        params: clean({ includeInactive }),
      }),
      providesTags: (_r, _e, { garmentTypeId }) => [{ type: "Template", id: garmentTypeId }],
    }),
    saveTemplate: b.mutation<Template, { garmentTypeId: number; rowVersion: number; fields: TemplateField[] }>({
      query: ({ garmentTypeId, rowVersion, fields }) => ({
        url: `/garment-types/${garmentTypeId}/template`,
        method: "PUT",
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        body: { rowVersion, fields: fields.map(({ id: _id, ...f }) => f) },
      }),
      invalidatesTags: (_r, _e, { garmentTypeId }) => [{ type: "Template", id: garmentTypeId }],
    }),

    // ---- Measurements ----
    customerProfiles: b.query<MeasurementProfile[], number>({
      query: (customerId) => `/customers/${customerId}/measurement-profiles`,
      providesTags: (_r, _e, customerId) => [{ type: "Profile", id: `customer-${customerId}` }],
    }),
    createProfile: b.mutation<
      MeasurementProfile,
      { customerId: number; body: { garmentTypeId: number; label: string; fitContext?: string } }
    >({
      query: ({ customerId, body }) => ({ url: `/customers/${customerId}/measurement-profiles`, method: "POST", body }),
      invalidatesTags: (_r, _e, { customerId }) => [
        { type: "Profile", id: `customer-${customerId}` },
        { type: "Customer", id: customerId },
        { type: "Activity", id: customerId },
      ],
    }),
    profile: b.query<ProfileDetail, number>({
      query: (id) => `/measurement-profiles/${id}`,
      providesTags: (_r, _e, id) => [{ type: "Profile", id }],
    }),
    updateProfile: b.mutation<
      MeasurementProfile,
      { id: number; customerId: number; body: { label: string; fitContext?: string; active: boolean; rowVersion: number } }
    >({
      query: ({ id, body }) => ({ url: `/measurement-profiles/${id}`, method: "PUT", body }),
      invalidatesTags: (_r, _e, { id, customerId }) => [
        { type: "Profile", id },
        { type: "Profile", id: `customer-${customerId}` },
        { type: "Activity", id: customerId },
      ],
    }),
    createVersion: b.mutation<MeasurementVersion, { profileId: number; customerId: number; body: CreateVersionInput }>({
      query: ({ profileId, body }) => ({ url: `/measurement-profiles/${profileId}/versions`, method: "POST", body }),
      invalidatesTags: (_r, _e, { profileId, customerId }) => [
        { type: "Profile", id: profileId },
        { type: "Profile", id: `customer-${customerId}` },
        { type: "Activity", id: customerId },
        "Dashboard",
      ],
    }),
    version: b.query<MeasurementVersion, { profileId: number; versionNo: number }>({
      query: ({ profileId, versionNo }) => `/measurement-profiles/${profileId}/versions/${versionNo}`,
    }),
    compare: b.query<CompareResponse, { profileId: number; from: number; to: number }>({
      query: ({ profileId, from, to }) => ({ url: `/measurement-profiles/${profileId}/compare`, params: { from, to } }),
    }),

    // ---- Administration ----
    staffList: b.query<PageResponse<Staff>, { q?: string; role?: string; active?: boolean; page?: number }>({
      query: (p) => ({ url: "/staff", params: clean({ ...p, size: 25 }) }),
      providesTags: ["Staff"],
    }),
    createStaff: b.mutation<
      Staff,
      { email: string; fullName: string; phone?: string; role: string; temporaryPassword: string }
    >({
      query: (body) => ({ url: "/staff", method: "POST", body }),
      invalidatesTags: ["Staff"],
    }),
    updateStaff: b.mutation<
      Staff,
      {
        id: number;
        body: {
          email: string;
          fullName: string;
          phone?: string;
          role: string;
          active: boolean;
          rowVersion: number;
        };
      }
    >({
      query: ({ id, body }) => ({ url: `/staff/${id}`, method: "PUT", body }),
      invalidatesTags: ["Staff", "Me"],
    }),
    resetStaffPassword: b.mutation<void, { id: number; temporaryPassword: string }>({
      query: ({ id, temporaryPassword }) => ({ url: `/staff/${id}/password-reset`, method: "POST", body: { temporaryPassword } }),
      invalidatesTags: ["Staff"],
    }),
    roles: b.query<RoleMatrix, void>({ query: () => "/roles", providesTags: ["Roles"] }),
    updateRolePermissions: b.mutation<unknown, { code: string; permissions: Permission[] }>({
      query: ({ code, permissions }) => ({ url: `/roles/${code}/permissions`, method: "PUT", body: { permissions } }),
      invalidatesTags: ["Roles", "Me"],
    }),
    auditEvents: b.query<
      PageResponse<AuditEvent>,
      { entityType?: string; entityId?: string; from?: string; to?: string; page: number }
    >({
      query: (p) => ({ url: "/audit-events", params: clean(p) }),
      providesTags: ["Audit"],
    }),

    // ---- Orders ----
    orders: b.query<PageResponse<OrderSummary>, OrderListParams>({
      query: (p) => ({ url: "/orders", params: clean({ ...p }) }),
      providesTags: ["OrderList"],
    }),
    customerOrders: b.query<PageResponse<OrderSummary>, { customerId: number; page?: number }>({
      query: ({ customerId, page }) => ({ url: `/customers/${customerId}/orders`, params: clean({ page, size: 50 }) }),
      providesTags: ["OrderList"],
    }),
    order: b.query<Order, number>({
      query: (id) => `/orders/${id}`,
      providesTags: (_r, _e, id) => [{ type: "Order", id }],
    }),
    orderItem: b.query<ItemDetail, { orderId: number; itemId: number }>({
      query: ({ orderId, itemId }) => `/orders/${orderId}/items/${itemId}`,
      providesTags: (_r, _e, { itemId }) => [{ type: "OrderItem", id: itemId }],
    }),
    orderTimeline: b.query<PageResponse<AuditEvent>, number>({
      query: (id) => ({ url: `/orders/${id}/timeline`, params: { size: 100 } }),
      providesTags: (_r, _e, id) => [{ type: "OrderTimeline", id }],
    }),
    createOrder: b.mutation<Order, CreateOrderInput>({
      query: (body) => ({ url: "/orders", method: "POST", body }),
      invalidatesTags: (_r, _e, body) => [
        "OrderList",
        "Dashboard",
        "CustomerList",
        "Production",
        { type: "Customer", id: body.customerId },
        { type: "Activity", id: body.customerId },
      ],
    }),
    updateOrder: b.mutation<Order, OrderAction & { body: UpdateOrderInput }>({
      query: ({ id, body }) => ({ url: `/orders/${id}`, method: "PUT", body }),
      invalidatesTags: orderTags,
    }),
    confirmOrder: b.mutation<Order, OrderAction & { body: { rowVersion: number; advancePayment?: PaymentInput } }>({
      query: ({ id, body }) => ({ url: `/orders/${id}/confirm`, method: "POST", body }),
      invalidatesTags: orderTags,
    }),
    cancelOrder: b.mutation<Order, OrderAction & { body: { reason: string; rowVersion: number } }>({
      query: ({ id, body }) => ({ url: `/orders/${id}/cancel`, method: "POST", body }),
      invalidatesTags: orderTags,
    }),
    reopenOrder: b.mutation<Order, OrderAction & { body: { reason?: string; rowVersion: number } }>({
      query: ({ id, body }) => ({ url: `/orders/${id}/reopen`, method: "POST", body }),
      invalidatesTags: orderTags,
    }),
    addOrderItem: b.mutation<Order, OrderAction & { body: OrderItemInput }>({
      query: ({ id, body }) => ({ url: `/orders/${id}/items`, method: "POST", body }),
      invalidatesTags: orderTags,
    }),
    updateOrderItem: b.mutation<
      Order,
      OrderAction & {
        itemId: number;
        body: { quantity: number; unitPrice?: number; dueDate?: string; design?: Design; measurementsNotRequired: boolean; rowVersion: number };
      }
    >({
      query: ({ id, itemId, body }) => ({ url: `/orders/${id}/items/${itemId}`, method: "PUT", body }),
      invalidatesTags: orderTags,
    }),
    removeOrderItem: b.mutation<Order, OrderAction & { itemId: number }>({
      query: ({ id, itemId }) => ({ url: `/orders/${id}/items/${itemId}`, method: "DELETE" }),
      invalidatesTags: orderTags,
    }),
    cancelOrderItem: b.mutation<Order, OrderAction & { itemId: number; body: { reason: string; rowVersion: number } }>({
      query: ({ id, itemId, body }) => ({ url: `/orders/${id}/items/${itemId}/cancel`, method: "POST", body }),
      invalidatesTags: orderTags,
    }),
    changeItemStatus: b.mutation<Order, OrderAction & { itemId: number; body: { status: ItemStatus; note?: string; rowVersion: number } }>({
      query: ({ id, itemId, body }) => ({ url: `/orders/${id}/items/${itemId}/status`, method: "POST", body }),
      invalidatesTags: orderTags,
    }),
    replaceItemMeasurements: b.mutation<Order, OrderAction & { itemId: number; body: { measurement: MeasurementInput; rowVersion: number } }>({
      query: ({ id, itemId, body }) => ({ url: `/orders/${id}/items/${itemId}/measurements/snapshot`, method: "POST", body }),
      invalidatesTags: orderTags,
    }),
    recordPayment: b.mutation<Order, OrderAction & { body: PaymentInput }>({
      query: ({ id, body }) => ({ url: `/orders/${id}/payments`, method: "POST", body }),
      invalidatesTags: orderTags,
    }),
    uploadAttachment: b.mutation<OrderAttachment, OrderAction & { file: File; itemId?: number; caption?: string }>({
      query: ({ id, file, itemId, caption }) => {
        const form = new FormData();
        form.append("file", file);
        if (itemId) form.append("itemId", String(itemId));
        if (caption) form.append("caption", caption);
        return { url: `/orders/${id}/attachments`, method: "POST", body: form };
      },
      invalidatesTags: orderTags,
    }),
    deleteAttachment: b.mutation<void, OrderAction & { attachmentId: number }>({
      query: ({ id, attachmentId }) => ({ url: `/orders/${id}/attachments/${attachmentId}`, method: "DELETE" }),
      invalidatesTags: orderTags,
    }),

    // ---- Production ----
    productionStages: b.query<ProductionStage[], void>({ query: () => "/production/stages", providesTags: ["Stages"] }),
    updateProductionStage: b.mutation<ProductionStage, { code: ItemStatus; enabled: boolean; rowVersion: number }>({
      query: ({ code, ...body }) => ({ url: `/production/stages/${code}`, method: "PUT", body }),
      invalidatesTags: ["Stages", "Production", "Order", "OrderItem", "Dashboard"],
    }),
    productionBoard: b.query<ProductionBoard, BoardParams>({
      query: (p) => ({ url: "/production/board", params: clean({ ...p }) }),
      providesTags: ["Production"],
    }),
    productionTasks: b.query<PageResponse<ProductionTask>, TaskListParams>({
      query: (p) => ({ url: "/production/tasks", params: clean({ ...p }) }),
      providesTags: ["Production"],
    }),
    workload: b.query<Workload[], void>({ query: () => "/production/workload", providesTags: ["Production"] }),
    tailorWorkload: b.query<WorkloadDetail, number>({
      query: (id) => `/production/tailors/${id}/workload`,
      providesTags: ["Production"],
    }),
    productionTrials: b.query<Trial[], { from: string; to: string; status?: TrialStatus | "" }>({
      query: (p) => ({ url: "/production/trials", params: clean(p) }),
      providesTags: ["Production"],
    }),
    myWork: b.query<ProductionTask[], WorkView>({
      query: (view) => ({ url: "/production/my-work", params: { view } }),
      providesTags: ["Production"],
    }),
    job: b.query<JobDetail, number>({ query: (taskId) => `/production/my-work/tasks/${taskId}`, providesTags: ["Production"] }),
    garmentProduction: b.query<GarmentProduction, { orderId: number; itemId: number }>({
      query: ({ orderId, itemId }) => `/orders/${orderId}/items/${itemId}/production`,
      providesTags: ["Production"],
    }),
    createTask: b.mutation<
      ProductionTask,
      { orderItemId: number; type: TaskType; assigneeId?: number; dueDate?: string; instructions?: string }
    >({
      query: (body) => ({ url: "/production/tasks", method: "POST", body }),
      invalidatesTags: productionTags,
    }),
    updateTask: b.mutation<ProductionTask, { id: number; body: { dueDate?: string; instructions?: string; rowVersion: number } }>({
      query: ({ id, body }) => ({ url: `/production/tasks/${id}`, method: "PUT", body }),
      invalidatesTags: productionTags,
    }),
    assignTask: b.mutation<ProductionTask, { id: number; body: { assigneeId: number | null; note?: string; rowVersion: number } }>({
      query: ({ id, body }) => ({ url: `/production/tasks/${id}/assign`, method: "PUT", body }),
      invalidatesTags: productionTags,
    }),
    changeTaskStatus: b.mutation<ProductionTask, { id: number; body: { status: TaskStatus; note?: string; rowVersion: number } }>({
      query: ({ id, body }) => ({ url: `/production/tasks/${id}/status`, method: "PATCH", body }),
      invalidatesTags: productionTags,
    }),
    scheduleTrial: b.mutation<GarmentProduction, GarmentAction & { body: { scheduledAt: string; notes?: string } }>({
      query: ({ orderId, itemId, body }) => ({ url: `/orders/${orderId}/items/${itemId}/trials`, method: "POST", body }),
      invalidatesTags: productionTags,
    }),
    rescheduleTrial: b.mutation<GarmentProduction, GarmentAction & { trialId: number; body: { scheduledAt: string; notes?: string; rowVersion: number } }>({
      query: ({ orderId, itemId, trialId, body }) => ({ url: `/orders/${orderId}/items/${itemId}/trials/${trialId}`, method: "PUT", body }),
      invalidatesTags: productionTags,
    }),
    cancelTrial: b.mutation<GarmentProduction, GarmentAction & { trialId: number; body: { reason: string; rowVersion: number } }>({
      query: ({ orderId, itemId, trialId, body }) => ({ url: `/orders/${orderId}/items/${itemId}/trials/${trialId}/cancel`, method: "POST", body }),
      invalidatesTags: productionTags,
    }),
    recordTrialResult: b.mutation<
      GarmentProduction,
      GarmentAction & {
        trialId: number;
        body: { outcome: TrialOutcome; feedback?: string; alteration?: AlterationPlan; retrialAt?: string; rowVersion: number };
      }
    >({
      query: ({ orderId, itemId, trialId, body }) => ({ url: `/orders/${orderId}/items/${itemId}/trials/${trialId}/result`, method: "POST", body }),
      invalidatesTags: productionTags,
    }),
    createAlteration: b.mutation<
      GarmentProduction,
      GarmentAction & { body: { reason: string; instructions?: string; dueDate?: string; assigneeId?: number; itemRowVersion: number } }
    >({
      query: ({ orderId, itemId, body }) => ({ url: `/orders/${orderId}/items/${itemId}/alterations`, method: "POST", body }),
      invalidatesTags: productionTags,
    }),
    recordQualityCheck: b.mutation<
      GarmentProduction,
      GarmentAction & {
        body: { result: QcResult; checklist: ChecklistItem[]; defects?: string; notes?: string; alteration?: AlterationPlan; itemRowVersion: number };
      }
    >({
      query: ({ orderId, itemId, body }) => ({ url: `/orders/${orderId}/items/${itemId}/quality-checks`, method: "POST", body }),
      invalidatesTags: productionTags,
    }),

    // ---- Inventory ----
    inventoryItems: b.query<PageResponse<InventoryItem>, InventoryItemParams>({
      query: (p) => ({ url: "/inventory/items", params: clean({ ...p }) }),
      providesTags: ["Inventory"],
    }),
    inventoryItem: b.query<InventoryItem, number>({ query: (id) => `/inventory/items/${id}`, providesTags: ["Inventory"] }),
    stockMovements: b.query<PageResponse<StockMovement>, { itemId: number; page: number }>({
      query: ({ itemId, page }) => ({ url: `/inventory/items/${itemId}/transactions`, params: { page } }),
      providesTags: ["Inventory"],
    }),
    saveInventoryItem: b.mutation<InventoryItem, { id?: number; body: InventoryItemInput }>({
      query: ({ id, body }) => ({ url: id ? `/inventory/items/${id}` : "/inventory/items", method: id ? "PUT" : "POST", body }),
      invalidatesTags: inventoryTags,
    }),
    consumeStock: b.mutation<InventoryItem, { id: number; body: { quantity: number; garmentCode?: string; reason?: string } }>({
      query: ({ id, body }) => ({ url: `/inventory/items/${id}/consumption`, method: "POST", body }),
      invalidatesTags: inventoryTags,
    }),
    adjustStock: b.mutation<InventoryItem, { id: number; body: { change: number; reason: string } }>({
      query: ({ id, body }) => ({ url: `/inventory/items/${id}/adjustments`, method: "POST", body }),
      invalidatesTags: inventoryTags,
    }),
    suppliers: b.query<Supplier[], { includeInactive?: boolean } | void>({
      query: (p) => ({ url: "/inventory/suppliers", params: clean({ ...p }) }),
      providesTags: ["Inventory"],
    }),
    saveSupplier: b.mutation<Supplier, { id?: number; body: SupplierInput }>({
      query: ({ id, body }) => ({ url: id ? `/inventory/suppliers/${id}` : "/inventory/suppliers", method: id ? "PUT" : "POST", body }),
      invalidatesTags: inventoryTags,
    }),
    purchaseReceipts: b.query<PageResponse<PurchaseReceipt>, { supplierId?: number; page: number }>({
      query: (p) => ({ url: "/inventory/receipts", params: clean({ ...p }) }),
      providesTags: ["Inventory"],
    }),
    receiveStock: b.mutation<PurchaseReceipt, PurchaseReceiptInput>({
      query: (body) => ({ url: "/inventory/receipts", method: "POST", body }),
      invalidatesTags: inventoryTags,
    }),

    // ---- Notifications ----
    notifications: b.query<NotificationFeed, void>({ query: () => "/notifications", providesTags: ["Notifications"] }),
    markNotificationsRead: b.mutation<void, string[]>({
      query: (keys) => ({ url: "/notifications/read", method: "POST", body: { keys } }),
      invalidatesTags: ["Notifications"],
    }),
    markAllNotificationsRead: b.mutation<void, void>({
      query: () => ({ url: "/notifications/read-all", method: "POST" }),
      invalidatesTags: ["Notifications"],
    }),
  }),
});

type GarmentAction = { orderId: number; itemId: number };

/** A customer's own files, or the reference images of one of their measurement profiles when profileId is set. */
export type FileScope = { customerId: number; profileId?: number };

function filesPath({ customerId, profileId }: FileScope) {
  return profileId ? `/measurement-profiles/${profileId}/images` : `/customers/${customerId}/attachments`;
}

function fileTags(_r: unknown, _e: unknown, scope: FileScope) {
  return [{ type: "CustomerFiles" as const, id: filesPath(scope) }, { type: "Activity" as const, id: scope.customerId }, "Audit" as const];
}

export function customerFileUrl(scope: FileScope, fileId: number): string {
  return `/api/v1${filesPath(scope)}/${fileId}/content`;
}

function inventoryTags() {
  return ["Inventory" as const, "Notifications" as const, "Dashboard" as const, "Audit" as const];
}

/**
 * Production changes can move garments, so they refresh production views, orders, garments, timelines, customer
 * activity and the dashboard.
 */
function productionTags() {
  return [
    "Production" as const,
    "Order" as const,
    "OrderItem" as const,
    "OrderList" as const,
    "OrderTimeline" as const,
    "Activity" as const,
    "Dashboard" as const,
    "Notifications" as const,
  ];
}

/** URL for a reference file of the garment behind one of the signed-in tailor's tasks. */
export function jobAttachmentUrl(taskId: number, attachmentId: number): string {
  return `/api/v1/production/my-work/tasks/${taskId}/attachments/${attachmentId}/content`;
}

/**
 * Every order change can affect the order, its garments, lists, the dashboard, the customer's record and the
 * production views (confirming, cancelling and reopening add or remove garments from the board and task lists).
 */
type OrderAction = { id: number; customerId: number };
function orderTags(_r: unknown, _e: unknown, { id, customerId }: OrderAction) {
  return [
    { type: "Order" as const, id },
    { type: "OrderTimeline" as const, id },
    "OrderItem" as const,
    "OrderList" as const,
    "Dashboard" as const,
    "CustomerList" as const,
    "Production" as const,
    "Notifications" as const,
    { type: "Customer" as const, id: customerId },
    { type: "Activity" as const, id: customerId },
  ];
}

/** URL for an attachment's file, served through the same-origin API proxy. */
export function attachmentUrl(orderId: number, attachmentId: number): string {
  return `/api/v1/orders/${orderId}/attachments/${attachmentId}/content`;
}

export const {
  useMeQuery,
  useLoginMutation,
  useLogoutMutation,
  useChangePasswordMutation,
  usePasswordResetAvailabilityQuery,
  useRequestPasswordResetMutation,
  useConfirmPasswordResetMutation,
  useCustomerFilesQuery,
  useUploadCustomerFileMutation,
  useDeleteCustomerFileMutation,
  useCustomerPaymentsQuery,
  useDesignPreferencesQuery,
  useDashboardQuery,
  useCustomersQuery,
  useLazyMobileMatchesQuery,
  useCustomerQuery,
  useCreateCustomerMutation,
  useUpdateCustomerMutation,
  useSetCustomerStatusMutation,
  useSaveAddressMutation,
  useDeleteAddressMutation,
  useCustomerActivityQuery,
  useGarmentTypesQuery,
  useCreateGarmentTypeMutation,
  useUpdateGarmentTypeMutation,
  useTemplateQuery,
  useSaveTemplateMutation,
  useCustomerProfilesQuery,
  useCreateProfileMutation,
  useProfileQuery,
  useUpdateProfileMutation,
  useCreateVersionMutation,
  useVersionQuery,
  useLazyVersionQuery,
  useCompareQuery,
  useStaffListQuery,
  useCreateStaffMutation,
  useUpdateStaffMutation,
  useResetStaffPasswordMutation,
  useRolesQuery,
  useUpdateRolePermissionsMutation,
  useAuditEventsQuery,
  useOrdersQuery,
  useCustomerOrdersQuery,
  useOrderQuery,
  useOrderItemQuery,
  useOrderTimelineQuery,
  useCreateOrderMutation,
  useUpdateOrderMutation,
  useConfirmOrderMutation,
  useCancelOrderMutation,
  useReopenOrderMutation,
  useAddOrderItemMutation,
  useUpdateOrderItemMutation,
  useRemoveOrderItemMutation,
  useCancelOrderItemMutation,
  useChangeItemStatusMutation,
  useReplaceItemMeasurementsMutation,
  useRecordPaymentMutation,
  useUploadAttachmentMutation,
  useDeleteAttachmentMutation,
  useProductionStagesQuery,
  useUpdateProductionStageMutation,
  useProductionBoardQuery,
  useProductionTasksQuery,
  useWorkloadQuery,
  useTailorWorkloadQuery,
  useProductionTrialsQuery,
  useMyWorkQuery,
  useJobQuery,
  useGarmentProductionQuery,
  useCreateTaskMutation,
  useUpdateTaskMutation,
  useAssignTaskMutation,
  useChangeTaskStatusMutation,
  useScheduleTrialMutation,
  useRescheduleTrialMutation,
  useCancelTrialMutation,
  useRecordTrialResultMutation,
  useCreateAlterationMutation,
  useRecordQualityCheckMutation,
  useInventoryItemsQuery,
  useInventoryItemQuery,
  useStockMovementsQuery,
  useSaveInventoryItemMutation,
  useConsumeStockMutation,
  useAdjustStockMutation,
  useSuppliersQuery,
  useSaveSupplierMutation,
  usePurchaseReceiptsQuery,
  useReceiveStockMutation,
  useNotificationsQuery,
  useMarkNotificationsReadMutation,
  useMarkAllNotificationsReadMutation,
} = bmsApi;
