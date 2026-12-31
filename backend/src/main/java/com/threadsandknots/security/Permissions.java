package com.threadsandknots.security;

/**
 * Permission codes seeded in {@code permissions}. Authorities on the authenticated principal use these exact codes.
 */
public final class Permissions {

    public static final String DASHBOARD_VIEW = "DASHBOARD_VIEW";
    public static final String CUSTOMER_VIEW = "CUSTOMER_VIEW";
    public static final String CUSTOMER_MANAGE = "CUSTOMER_MANAGE";
    public static final String MEASUREMENT_VIEW = "MEASUREMENT_VIEW";
    public static final String MEASUREMENT_MANAGE = "MEASUREMENT_MANAGE";
    public static final String CATALOGUE_MANAGE = "CATALOGUE_MANAGE";
    public static final String STAFF_VIEW = "STAFF_VIEW";
    public static final String STAFF_MANAGE = "STAFF_MANAGE";
    public static final String ROLE_MANAGE = "ROLE_MANAGE";
    public static final String AUDIT_VIEW = "AUDIT_VIEW";
    public static final String ORDER_VIEW = "ORDER_VIEW";
    public static final String ORDER_MANAGE = "ORDER_MANAGE";
    public static final String ORDER_CANCEL = "ORDER_CANCEL";
    public static final String PRODUCTION_UPDATE = "PRODUCTION_UPDATE";
    public static final String PRODUCTION_VIEW = "PRODUCTION_VIEW";
    public static final String PRODUCTION_MANAGE = "PRODUCTION_MANAGE";
    public static final String PRODUCTION_OWN_WORK = "PRODUCTION_OWN_WORK";
    public static final String PAYMENT_MANAGE = "PAYMENT_MANAGE";
    public static final String INVENTORY_VIEW = "INVENTORY_VIEW";
    public static final String INVENTORY_MANAGE = "INVENTORY_MANAGE";

    public static final String OWNER_ROLE = "OWNER";

    private Permissions() {
    }
}
