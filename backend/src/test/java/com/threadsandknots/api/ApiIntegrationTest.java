package com.threadsandknots.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.after;
import static org.mockito.Mockito.timeout;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.Cookie;
import java.nio.file.Path;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.flyway.FlywayMigrationStrategy;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.MockMultipartHttpServletRequestBuilder;

/**
 * End-to-end API tests against a real PostgreSQL database (schema is cleaned and re-migrated on startup).
 * Enable with TNK_TEST_DB_URL, TNK_TEST_DB_USER and TNK_TEST_DB_PASSWORD pointing at a disposable database.
 */
@SpringBootTest
@AutoConfigureMockMvc
@EnabledIfEnvironmentVariable(named = "TNK_TEST_DB_URL", matches = ".+")
class ApiIntegrationTest {

    private static final String OWNER_EMAIL = "owner.test@threadsandknots.local";
    private static final String OWNER_PASSWORD = "Integration-Test-2025";

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", () -> System.getenv("TNK_TEST_DB_URL"));
        registry.add("spring.datasource.username", () -> System.getenv("TNK_TEST_DB_USER"));
        registry.add("spring.datasource.password", () -> System.getenv("TNK_TEST_DB_PASSWORD"));
        registry.add("spring.flyway.clean-disabled", () -> "false");
        registry.add("tnk.bootstrap.owner-email", () -> OWNER_EMAIL);
        registry.add("tnk.bootstrap.owner-password", () -> OWNER_PASSWORD);
        registry.add("tnk.bootstrap.owner-name", () -> "Test Owner");
        registry.add("server.servlet.session.cookie.secure", () -> "false");
        registry.add("tnk.storage.attachments-dir",
                () -> Path.of(System.getProperty("java.io.tmpdir"), "tnk-test-attachments").toString());
        registry.add("spring.mail.host", () -> "localhost");
        registry.add("tnk.mail.from", () -> "no-reply@threadsandknots.local");
        registry.add("tnk.app-url", () -> "https://bms.example.test/");
    }

    @TestConfiguration
    static class CleanDatabase {
        @Bean
        FlywayMigrationStrategy cleanMigrate() {
            return (Flyway flyway) -> {
                flyway.clean();
                flyway.migrate();
            };
        }
    }

    @Autowired
    MockMvc mvc;
    @Autowired
    ObjectMapper json;
    @Autowired
    JdbcTemplate jdbc;
    @MockitoBean
    JavaMailSender mail;

    /** Browser-like client: keeps cookies and echoes the XSRF cookie as a header, as the frontend does. */
    class Client {
        private final Map<String, String> cookies = new LinkedHashMap<>();
        int status;
        JsonNode body;

        Client send(HttpMethod method, String path, Object payload) throws Exception {
            MockHttpServletRequestBuilder req = request(method, path).contentType(MediaType.APPLICATION_JSON);
            if (payload != null) {
                req.content(json.writeValueAsBytes(payload));
            }
            if (!cookies.isEmpty()) {
                req.cookie(cookies.entrySet().stream().map(e -> new Cookie(e.getKey(), e.getValue()))
                        .toArray(Cookie[]::new));
            }
            if (cookies.containsKey("XSRF-TOKEN")) {
                req.header("X-XSRF-TOKEN", cookies.get("XSRF-TOKEN"));
            }
            MockHttpServletResponse res = mvc.perform(req).andReturn().getResponse();
            for (Cookie c : res.getCookies()) {
                if (c.getMaxAge() == 0 || c.getValue().isEmpty()) {
                    cookies.remove(c.getName());
                } else {
                    cookies.put(c.getName(), c.getValue());
                }
            }
            status = res.getStatus();
            String text = res.getContentAsString();
            body = text.isEmpty() ? null : json.readTree(text);
            return this;
        }

        Client get(String path) throws Exception {
            return send(HttpMethod.GET, path, null);
        }

        Client post(String path, Object payload) throws Exception {
            return send(HttpMethod.POST, path, payload);
        }

        Client put(String path, Object payload) throws Exception {
            return send(HttpMethod.PUT, path, payload);
        }

        Client patch(String path, Object payload) throws Exception {
            return send(HttpMethod.PATCH, path, payload);
        }

        Client expect(int expected) {
            assertThat(status).as("HTTP status, body: %s", body).isEqualTo(expected);
            return this;
        }

        String code() {
            return body.path("code").asText();
        }

        Client login(String email, String password) throws Exception {
            get("/api/v1/auth/csrf").expect(200);
            return post("/api/v1/auth/login", Map.of("email", email, "password", password)).expect(200);
        }

        Client delete(String path) throws Exception {
            return send(HttpMethod.DELETE, path, null);
        }

        /** Multipart upload with the same cookies and CSRF header as JSON calls. */
        Client upload(String path, MockMultipartFile file, Map<String, String> params) throws Exception {
            MockMultipartHttpServletRequestBuilder req = multipart(path).file(file);
            params.forEach(req::param);
            req.cookie(cookies.entrySet().stream().map(e -> new Cookie(e.getKey(), e.getValue()))
                    .toArray(Cookie[]::new));
            req.header("X-XSRF-TOKEN", cookies.get("XSRF-TOKEN"));
            MockHttpServletResponse res = mvc.perform(req).andReturn().getResponse();
            status = res.getStatus();
            String text = res.getContentAsString();
            body = text.isEmpty() ? null : json.readTree(text);
            return this;
        }

        MockHttpServletResponse raw(String path) throws Exception {
            return mvc.perform(request(HttpMethod.GET, path).cookie(cookies.entrySet().stream()
                    .map(e -> new Cookie(e.getKey(), e.getValue())).toArray(Cookie[]::new))).andReturn().getResponse();
        }
    }

    private Client owner() throws Exception {
        return new Client().login(OWNER_EMAIL, OWNER_PASSWORD);
    }

    private static String unique() {
        return UUID.randomUUID().toString().substring(0, 8);
    }

    private long createCustomer(Client c, String mobile) throws Exception {
        return c.post("/api/v1/customers", Map.of("fullName", "Anitha " + unique(), "mobile", mobile,
                "source", "WALK_IN", "marketingConsent", false)).expect(201).body.get("id").asLong();
    }

    private Client staff(Client owner, String role) throws Exception {
        String email = role.toLowerCase() + "." + unique() + "@threadsandknots.local";
        owner.post("/api/v1/staff", Map.of("email", email, "fullName", "Staff " + role, "role", role,
                "temporaryPassword", "Temporary-Pass-91")).expect(201);
        Client client = new Client().login(email, "Temporary-Pass-91");
        client.post("/api/v1/auth/password", Map.of("currentPassword", "Temporary-Pass-91",
                "newPassword", "Needle-And-Thread-7")).expect(204);
        return client;
    }

    @Test
    void stateChangingRequestsRequireCsrfToken() throws Exception {
        Client c = new Client();
        c.post("/api/v1/auth/login", Map.of("email", OWNER_EMAIL, "password", OWNER_PASSWORD)).expect(403);
        assertThat(c.code()).isEqualTo("CSRF_REJECTED");
        c.get("/api/v1/customers").expect(401);
    }

    @Test
    void temporaryPasswordMustBeChangedBeforeUsingTheApp() throws Exception {
        Client owner = owner();
        String email = "new." + unique() + "@threadsandknots.local";
        owner.post("/api/v1/staff", Map.of("email", email, "fullName", "New Manager", "role", "MANAGER",
                "temporaryPassword", "Temporary-Pass-91")).expect(201);
        Client manager = new Client().login(email, "Temporary-Pass-91");
        assertThat(manager.body.get("mustChangePassword").asBoolean()).isTrue();
        manager.get("/api/v1/customers").expect(403);
        assertThat(manager.code()).isEqualTo("PASSWORD_CHANGE_REQUIRED");
        manager.post("/api/v1/auth/password", Map.of("currentPassword", "Temporary-Pass-91",
                "newPassword", "Needle-And-Thread-7")).expect(204);
        manager.get("/api/v1/customers").expect(200);
    }

    @Test
    void permissionsAreEnforcedPerRoleAndApplyImmediately() throws Exception {
        Client owner = owner();
        Client tailor = staff(owner, "TAILOR");
        Client designer = staff(owner, "DESIGNER");

        tailor.get("/api/v1/customers").expect(403);
        designer.get("/api/v1/customers").expect(200);
        designer.post("/api/v1/customers", Map.of("fullName", "X", "mobile", "9000000001", "source", "OTHER",
                "marketingConsent", false)).expect(403);
        designer.get("/api/v1/audit-events").expect(403);
        designer.post("/api/v1/staff", Map.of("email", "x" + unique() + "@threadsandknots.local", "fullName", "X",
                "role", "OWNER", "temporaryPassword", "Temporary-Pass-91")).expect(403);

        owner.put("/api/v1/roles/OWNER/permissions", Map.of("permissions", Set.of())).expect(422);
        owner.put("/api/v1/roles/TAILOR/permissions", Map.of("permissions", Set.of("AUDIT_VIEW"))).expect(422);
        List<String> original = new ArrayList<>();
        for (JsonNode role : owner.get("/api/v1/roles").expect(200).body.get("roles")) {
            if (role.get("code").asText().equals("TAILOR")) {
                role.get("permissions").forEach(p -> original.add(p.asText()));
            }
        }
        owner.put("/api/v1/roles/TAILOR/permissions",
                Map.of("permissions", Set.of("DASHBOARD_VIEW", "CUSTOMER_VIEW"))).expect(200);
        try {
            tailor.get("/api/v1/customers").expect(200);
        } finally {
            owner.put("/api/v1/roles/TAILOR/permissions", Map.of("permissions", Set.copyOf(original))).expect(200);
        }
        tailor.get("/api/v1/customers").expect(403);
    }

    @Test
    void deactivatingStaffRevokesTheirSessionAndOwnersCannotLockThemselvesOut() throws Exception {
        Client owner = owner();
        Client manager = staff(owner, "MANAGER");
        JsonNode me = manager.get("/api/v1/auth/me").expect(200).body;
        JsonNode record = owner.get("/api/v1/staff/" + me.get("id").asLong()).expect(200).body;
        owner.put("/api/v1/staff/" + me.get("id").asLong(), Map.of("email", record.get("email").asText(),
                "fullName", record.get("fullName").asText(), "role", "MANAGER", "active", false,
                "rowVersion", record.get("rowVersion").asLong())).expect(200);
        manager.get("/api/v1/auth/me").expect(401);

        JsonNode self = owner.get("/api/v1/auth/me").body;
        JsonNode selfRecord = owner.get("/api/v1/staff/" + self.get("id").asLong()).body;
        owner.put("/api/v1/staff/" + self.get("id").asLong(), Map.of("email", OWNER_EMAIL, "fullName", "Test Owner",
                "role", "OWNER", "active", false, "rowVersion", selfRecord.get("rowVersion").asLong())).expect(422);
    }

    @Test
    void customerUpdatesUseOptimisticLocking() throws Exception {
        Client owner = owner();
        long id = createCustomer(owner, "9123456780");
        JsonNode customer = owner.get("/api/v1/customers/" + id).expect(200).body;
        Map<String, Object> update = new LinkedHashMap<>(Map.of("fullName", "Anitha Rao", "mobile", "+91 91234 56780",
                "source", "REFERRAL", "marketingConsent", true, "rowVersion", customer.get("rowVersion").asLong()));
        JsonNode updated = owner.put("/api/v1/customers/" + id, update).expect(200).body;
        assertThat(updated.get("mobile").asText()).isEqualTo("9123456780");
        assertThat(updated.has("consentUpdatedAt")).isTrue();

        owner.put("/api/v1/customers/" + id, update).expect(409);
        assertThat(owner.code()).isEqualTo("STALE_RECORD");
        assertThat(owner.get("/api/v1/customers/mobile-matches?mobile=09123456780").body).hasSize(1);
    }

    @Test
    void templateEditsAreVersionedAndKeepHistoryReadable() throws Exception {
        Client owner = owner();
        long typeId = owner.post("/api/v1/garment-types", Map.of("code", "CAPE_" + unique().toUpperCase()
                .replaceAll("[^A-Z0-9]", "X"), "name", "Cape", "displayOrder", 90))
                .expect(201).body.get("id").asLong();
        String path = "/api/v1/garment-types/" + typeId + "/template";
        JsonNode empty = owner.get(path).expect(200).body;
        Map<String, Object> length = new LinkedHashMap<>(Map.of("fieldKey", "cape_length", "label", "Length",
                "dataType", "LENGTH", "required", true, "displayOrder", 1,
                "minValue", 20, "maxValue", 150, "active", true));
        Map<String, Object> notes = Map.of("fieldKey", "style_notes", "label", "Style notes",
                "dataType", "TEXT", "required", false, "displayOrder", 2, "active", true);
        JsonNode saved = owner.put(path, Map.of("rowVersion", empty.get("rowVersion").asLong(),
                "fields", List.of(length, notes))).expect(200).body;
        assertThat(saved.get("revision").asInt()).isEqualTo(empty.get("revision").asInt() + 1);

        Map<String, Object> retyped = new LinkedHashMap<>(length);
        retyped.put("dataType", "NUMBER");
        owner.put(path, Map.of("rowVersion", saved.get("rowVersion").asLong(), "fields", List.of(retyped)))
                .expect(422);
        assertThat(owner.code()).isEqualTo("FIELD_TYPE_IMMUTABLE");

        JsonNode trimmed = owner.put(path, Map.of("rowVersion", saved.get("rowVersion").asLong(),
                "fields", List.of(length))).expect(200).body;
        assertThat(trimmed.get("fields")).hasSize(2);
        assertThat(trimmed.get("fields").findValuesAsText("fieldKey")).containsExactly("cape_length", "style_notes");
        assertThat(owner.get(path).body.get("fields").findValuesAsText("fieldKey")).containsExactly("cape_length");
        owner.put(path, Map.of("rowVersion", saved.get("rowVersion").asLong(), "fields", List.of(length)))
                .expect(409);
    }

    @Test
    void measurementVersionsAreImmutableTemplateValidatedAndComparable() throws Exception {
        Client owner = owner();
        long customerId = createCustomer(owner, "9988776655");
        JsonNode types = owner.get("/api/v1/garment-types").expect(200).body;
        long kurti = 0;
        for (JsonNode t : types) {
            if (t.get("code").asText().equals("KURTI")) {
                kurti = t.get("id").asLong();
            }
        }
        JsonNode template = owner.get("/api/v1/garment-types/" + kurti + "/template").expect(200).body;
        long profileId = owner.post("/api/v1/customers/" + customerId + "/measurement-profiles",
                Map.of("garmentTypeId", kurti, "label", "Daily wear")).expect(201).body.get("id").asLong();

        Map<String, Object> values = new LinkedHashMap<>();
        for (JsonNode f : template.get("fields")) {
            if (f.get("required").asBoolean() && f.get("dataType").asText().equals("LENGTH")) {
                double mid = (f.get("minValue").asDouble() + f.get("maxValue").asDouble()) / 2;
                values.put(f.get("fieldKey").asText(), Math.round(mid));
            }
        }
        String firstKey = values.keySet().iterator().next();
        String base = "/api/v1/measurement-profiles/" + profileId;
        String today = LocalDate.now().toString();

        owner.post(base + "/versions", Map.of("basedOnVersionNo", 0, "unit", "CM", "effectiveDate", today,
                "values", Map.of("not_a_field", 1))).expect(400);
        assertThat(owner.body.get("fieldErrors").findValuesAsText("code")).contains("UNKNOWN_FIELD", "REQUIRED");

        owner.post(base + "/versions", Map.of("basedOnVersionNo", 0, "unit", "CM", "effectiveDate", today,
                "values", values)).expect(201);
        Map<String, Object> changed = new LinkedHashMap<>(values);
        changed.put(firstKey, ((Number) values.get(firstKey)).doubleValue() + 2.5);
        owner.post(base + "/versions", Map.of("basedOnVersionNo", 0, "unit", "CM", "effectiveDate", today,
                "values", changed)).expect(409);
        assertThat(owner.code()).isEqualTo("VERSION_CONFLICT");
        owner.post(base + "/versions", Map.of("basedOnVersionNo", 1, "unit", "CM", "effectiveDate", today,
                "values", changed)).expect(201);

        JsonNode compare = owner.get(base + "/compare?from=1&to=2").expect(200).body;
        List<String> changedKeys = compare.get("rows").findParents("changed").stream()
                .filter(r -> r.get("changed").asBoolean()).map(r -> r.get("fieldKey").asText()).toList();
        assertThat(changedKeys).containsExactly(firstKey);

        JsonNode v1 = owner.get(base + "/versions/1").expect(200).body;
        assertThat(v1.get("values").findValues("numberValue").get(0).decimalValue())
                .isEqualByComparingTo(String.valueOf(values.values().iterator().next()));
        assertThatThrownBy(() -> jdbc.update("UPDATE measurement_values SET number_value = 1"))
                .hasMessageContaining("immutable");
        assertThatThrownBy(() -> jdbc.update("DELETE FROM audit_events"))
                .hasMessageContaining("immutable");

        JsonNode activity = owner.get("/api/v1/customers/" + customerId + "/activity").expect(200).body;
        assertThat(activity.get("items").findValuesAsText("action"))
                .contains("CUSTOMER_CREATED", "MEASUREMENT_PROFILE_CREATED", "MEASUREMENT_VERSION_CREATED");
    }

    @Test
    void validationMessagesStayEnglishWhateverTheAcceptLanguageHeader() throws Exception {
        Client owner = owner();
        Map<String, Object> invalid = Map.of("fullName", "", "mobile", "9000000000", "source", "WALK_IN",
                "marketingConsent", false, "email", "not-an-email");
        List<String> english = null;
        for (String lang : List.of("en", "de", "fr-FR", "te-IN", "ja")) {
            MockHttpServletRequestBuilder req = request(HttpMethod.POST, "/api/v1/customers")
                    .contentType(MediaType.APPLICATION_JSON).header("Accept-Language", lang)
                    .content(json.writeValueAsBytes(invalid))
                    .cookie(owner.cookies.entrySet().stream().map(e -> new Cookie(e.getKey(), e.getValue()))
                            .toArray(Cookie[]::new))
                    .header("X-XSRF-TOKEN", owner.cookies.get("XSRF-TOKEN"));
            MockHttpServletResponse res = mvc.perform(req).andReturn().getResponse();
            assertThat(res.getStatus()).isEqualTo(400);
            List<String> messages = json.readTree(res.getContentAsString()).get("fieldErrors")
                    .findValuesAsText("message").stream().sorted().toList();
            if (english == null) {
                english = messages;
                assertThat(english).contains("must not be blank", "must be a well-formed email address");
            }
            assertThat(messages).as("messages for Accept-Language %s", lang).isEqualTo(english);
        }
    }

    @Test
    void seededDataIsEnglishOnly() throws Exception {
        Client owner = owner();
        JsonNode me = owner.get("/api/v1/auth/me").expect(200).body;
        assertThat(me.has("preferredLanguage")).isFalse();
        JsonNode roles = owner.get("/api/v1/roles").expect(200).body.get("roles");
        assertThat(roles.findValues("nameTe")).isEmpty();

        long blouse = 0;
        for (JsonNode t : owner.get("/api/v1/garment-types").expect(200).body) {
            assertThat(t.has("nameTe")).isFalse();
            if (t.get("code").asText().equals("BLOUSE")) {
                blouse = t.get("id").asLong();
            }
        }
        // Seeded choice options carry only value and English label, so the JSON maps cleanly to Choice.
        JsonNode fit = owner.get("/api/v1/garment-types/" + blouse + "/template").expect(200).body.get("fields")
                .findParents("fieldKey").stream().filter(f -> f.get("fieldKey").asText().equals("fit")).findFirst()
                .orElseThrow();
        assertThat(fit.has("labelTe")).isFalse();
        assertThat(fit.get("choices").findValuesAsText("label")).containsExactly("Snug", "Regular", "Relaxed");
        assertThat(fit.get("choices").findValues("labelTe")).isEmpty();
    }

    @Test
    void choiceLabelEditsAdvanceTheTemplateRevision() throws Exception {
        Client owner = owner();
        long typeId = owner.post("/api/v1/garment-types", Map.of("code", "SHAWL_" + unique().toUpperCase()
                .replaceAll("[^A-Z0-9]", "X"), "name", "Shawl", "displayOrder", 95))
                .expect(201).body.get("id").asLong();
        String path = "/api/v1/garment-types/" + typeId + "/template";
        long rowVersion = owner.get(path).expect(200).body.get("rowVersion").asLong();
        Map<String, Object> drape = new LinkedHashMap<>(Map.of("fieldKey", "drape", "label", "Drape",
                "dataType", "CHOICE", "required", false, "displayOrder", 1, "active", true,
                "choices", List.of(Map.of("value", "LOOSE", "label", "Loose"))));
        JsonNode first = owner.put(path, Map.of("rowVersion", rowVersion, "fields", List.of(drape))).expect(200).body;

        drape.put("choices", List.of(Map.of("value", "LOOSE", "label", "Relaxed")));
        JsonNode relabelled = owner.put(path, Map.of("rowVersion", first.get("rowVersion").asLong(),
                "fields", List.of(drape))).expect(200).body;
        assertThat(relabelled.get("revision").asInt()).isEqualTo(first.get("revision").asInt() + 1);
        owner.put(path, Map.of("rowVersion", first.get("rowVersion").asLong(), "fields", List.of(drape))).expect(409);
    }

    @Test
    void movingTheDefaultAddressInvalidatesStaleEditsOfThePreviousDefault() throws Exception {
        Client owner = owner();
        long customerId = createCustomer(owner, "9876501234");
        String base = "/api/v1/customers/" + customerId + "/addresses";
        Map<String, Object> home = new LinkedHashMap<>(Map.of("label", "Home", "line1", "Road 1", "city", "Hyderabad",
                "state", "Telangana", "postalCode", "500034", "defaultAddress", true));
        JsonNode first = owner.post(base, home).expect(201).body;
        Map<String, Object> work = new LinkedHashMap<>(home);
        work.put("label", "Work");
        owner.post(base, work).expect(201);

        home.put("rowVersion", first.get("rowVersion").asLong());
        owner.put(base + "/" + first.get("id").asLong(), home).expect(409);
        assertThat(owner.code()).isEqualTo("STALE_RECORD");
        JsonNode addresses = owner.get("/api/v1/customers/" + customerId).expect(200).body.get("addresses");
        assertThat(addresses.findParents("defaultAddress").stream()
                .filter(a -> a.get("defaultAddress").asBoolean()).map(a -> a.get("label").asText()))
                .containsExactly("Work");
    }

    // ------------------------------------------------------------------ orders (Phase 2)

    private static String day(int plusDays) {
        return LocalDate.now(ZoneId.of("Asia/Kolkata")).plusDays(plusDays).toString();
    }

    private long garmentType(Client c, String code) throws Exception {
        for (JsonNode t : c.get("/api/v1/garment-types").expect(200).body) {
            if (t.get("code").asText().equals(code)) {
                return t.get("id").asLong();
            }
        }
        throw new AssertionError("Garment type " + code + " not seeded");
    }

    /** Mid-range centimetre values for every required length field of the garment's template. */
    private Map<String, Object> requiredLengths(Client c, long typeId) throws Exception {
        Map<String, Object> values = new LinkedHashMap<>();
        for (JsonNode f : c.get("/api/v1/garment-types/" + typeId + "/template").expect(200).body.get("fields")) {
            if (f.get("required").asBoolean() && f.get("dataType").asText().equals("LENGTH")) {
                values.put(f.get("fieldKey").asText(),
                        Math.round((f.get("minValue").asDouble() + f.get("maxValue").asDouble()) / 2));
            }
        }
        return values;
    }

    private long profileWithVersion(Client c, long customerId, long typeId, Map<String, Object> values)
            throws Exception {
        long profileId = c.post("/api/v1/customers/" + customerId + "/measurement-profiles",
                Map.of("garmentTypeId", typeId, "label", "Regular " + unique())).expect(201).body.get("id").asLong();
        c.post("/api/v1/measurement-profiles/" + profileId + "/versions", Map.of("basedOnVersionNo", 0,
                "unit", "CM", "effectiveDate", day(0), "values", values)).expect(201);
        return profileId;
    }

    private static Map<String, Object> simpleItem(long typeId, int price) {
        return Map.of("garmentTypeId", typeId, "quantity", 1, "unitPrice", price, "measurementsNotRequired", true);
    }

    private static JsonNode itemOf(JsonNode order, long itemId) {
        for (JsonNode i : order.get("items")) {
            if (i.get("id").asLong() == itemId) {
                return i;
            }
        }
        throw new AssertionError("Item " + itemId + " missing");
    }

    private JsonNode move(Client c, long orderId, long itemId, String status, String note) throws Exception {
        long rowVersion = itemOf(c.get("/api/v1/orders/" + orderId).expect(200).body, itemId)
                .get("rowVersion").asLong();
        Map<String, Object> body = new HashMap<>(Map.of("status", status, "rowVersion", rowVersion));
        if (note != null) {
            body.put("note", note);
        }
        return c.post("/api/v1/orders/" + orderId + "/items/" + itemId + "/status", body).expect(200).body;
    }

    @Test
    void ordersSnapshotMeasurementsSoLaterProfileChangesNeverAlterThem() throws Exception {
        Client owner = owner();
        long customerId = createCustomer(owner, "9811122233");
        long blouse = garmentType(owner, "BLOUSE");
        long kurti = garmentType(owner, "KURTI");
        Map<String, Object> blouseValues = requiredLengths(owner, blouse);
        long profileId = profileWithVersion(owner, customerId, blouse, blouseValues);

        Map<String, Object> order = new LinkedHashMap<>();
        order.put("customerId", customerId);
        order.put("channel", "WALK_IN");
        order.put("priority", "HIGH");
        order.put("promisedDate", day(10));
        order.put("discountAmount", 100);
        order.put("items", List.of(
                Map.of("garmentTypeId", blouse, "quantity", 2, "unitPrice", 1500,
                        "design", Map.of("style", "Boat neck", "fabric", "Silk"),
                        "measurement", Map.of("source", "PROFILE_VERSION", "profileId", profileId)),
                Map.of("garmentTypeId", kurti, "quantity", 1, "unitPrice", 2000,
                        "measurement", Map.of("source", "ORDER_ONLY", "unit", "CM",
                                "values", requiredLengths(owner, kurti)))));
        order.put("confirm", true);
        order.put("advancePayment", Map.of("amount", 1000, "method", "UPI", "reference", "UPI-123"));
        JsonNode created = owner.post("/api/v1/orders", order).expect(201).body;

        String number = created.get("orderNumber").asText();
        assertThat(number).matches("TN-\\d{4}-\\d{5}");
        assertThat(created.get("status").asText()).isEqualTo("CONFIRMED");
        assertThat(created.get("subtotal").decimalValue()).isEqualByComparingTo("5000");
        assertThat(created.get("totalAmount").decimalValue()).isEqualByComparingTo("4900");
        assertThat(created.get("paidAmount").decimalValue()).isEqualByComparingTo("1000");
        assertThat(created.get("balanceDue").decimalValue()).isEqualByComparingTo("3900");
        assertThat(created.get("paymentStatus").asText()).isEqualTo("PARTIALLY_PAID");
        assertThat(created.at("/payments/0/type").asText()).isEqualTo("ADVANCE");
        JsonNode blouseItem = created.get("items").get(0);
        assertThat(blouseItem.get("garmentCode").asText()).isEqualTo(number + "-01");
        assertThat(blouseItem.get("status").asText()).isEqualTo("RECEIVED");
        assertThat(blouseItem.at("/design/style").asText()).isEqualTo("Boat neck");
        assertThat(blouseItem.at("/measurement/source").asText()).isEqualTo("PROFILE_VERSION");
        assertThat(blouseItem.at("/measurement/versionNo").asInt()).isEqualTo(1);
        assertThat(created.at("/items/1/measurement/source").asText()).isEqualTo("ORDER_ONLY");

        // The customer's blouse measurements change after the order was confirmed (AC-06).
        String key = blouseValues.keySet().iterator().next();
        Map<String, Object> changed = new LinkedHashMap<>(blouseValues);
        changed.put(key, ((Number) blouseValues.get(key)).doubleValue() + 3);
        owner.post("/api/v1/measurement-profiles/" + profileId + "/versions", Map.of("basedOnVersionNo", 1,
                "unit", "CM", "effectiveDate", day(0), "values", changed)).expect(201);

        long orderId = created.get("id").asLong();
        long itemId = blouseItem.get("id").asLong();
        JsonNode detail = owner.get("/api/v1/orders/" + orderId + "/items/" + itemId).expect(200).body;
        assertThat(detail.at("/measurement/summary/versionNo").asInt()).isEqualTo(1);
        assertThat(detail.at("/measurement/summary/profileLatestVersionNo").asInt()).isEqualTo(2);
        JsonNode copied = detail.at("/measurement/values").findParents("fieldKey").stream()
                .filter(v -> v.get("fieldKey").asText().equals(key)).findFirst().orElseThrow();
        assertThat(copied.get("numberValue").decimalValue())
                .isEqualByComparingTo(String.valueOf(blouseValues.get(key)));

        long snapshotId = blouseItem.at("/measurement/id").asLong();
        assertThatThrownBy(() -> jdbc.update(
                "UPDATE order_item_measurement_values SET number_value = 1 WHERE snapshot_id = ?", snapshotId))
                .hasMessageContaining("immutable");
        assertThatThrownBy(() -> jdbc.update(
                "DELETE FROM order_item_measurement_values WHERE snapshot_id = ?", snapshotId))
                .hasMessageContaining("immutable");
        assertThatThrownBy(() -> jdbc.update("DELETE FROM order_payments WHERE order_id = ?", orderId))
                .hasMessageContaining("immutable");

        JsonNode history = owner.get("/api/v1/customers/" + customerId + "/orders").expect(200).body;
        assertThat(history.get("items").findValuesAsText("orderNumber")).containsExactly(number);
        JsonNode customer = owner.get("/api/v1/customers/" + customerId).body;
        assertThat(customer.get("orderCount").asLong()).isEqualTo(1);
        JsonNode listed = owner.get("/api/v1/customers?status=ALL&q=" + customer.get("customerCode").asText())
                .expect(200).body.get("items").get(0);
        assertThat(listed.get("orderCount").asInt()).isEqualTo(1);
        assertThat(listed.get("balanceDue").decimalValue()).isEqualByComparingTo("3900");
        JsonNode timeline = owner.get("/api/v1/orders/" + orderId + "/timeline").expect(200).body;
        assertThat(timeline.get("items").findValuesAsText("action"))
                .contains("ORDER_CREATED", "ORDER_CONFIRMED", "PAYMENT_RECORDED");
    }

    @Test
    void garmentStatusesFollowTheLifecycleAndDriveTheOrderStatus() throws Exception {
        Client owner = owner();
        long customerId = createCustomer(owner, "9822233344");
        long saree = garmentType(owner, "SAREE");
        long dress = garmentType(owner, "DRESS");
        JsonNode order = owner.post("/api/v1/orders", Map.of("customerId", customerId, "channel", "ONLINE",
                "promisedDate", day(5), "confirm", true,
                "items", List.of(simpleItem(saree, 800), simpleItem(dress, 1200)))).expect(201).body;
        long orderId = order.get("id").asLong();
        long first = order.at("/items/0/id").asLong();
        long second = order.at("/items/1/id").asLong();
        String items = "/api/v1/orders/" + orderId + "/items/";

        long rowVersion = order.at("/items/0/rowVersion").asLong();
        owner.post(items + first + "/status", Map.of("status", "STITCHING", "rowVersion", rowVersion)).expect(422);
        assertThat(owner.code()).isEqualTo("INVALID_TRANSITION");
        JsonNode cut = owner.post(items + first + "/status", Map.of("status", "CUTTING", "rowVersion", rowVersion))
                .expect(200).body;
        assertThat(cut.get("status").asText()).isEqualTo("IN_PROGRESS");
        owner.post(items + first + "/status", Map.of("status", "STITCHING", "rowVersion", rowVersion)).expect(409);
        assertThat(owner.code()).isEqualTo("STALE_RECORD");

        move(owner, orderId, first, "STITCHING", null);
        move(owner, orderId, first, "TRIAL", "Trial on Friday");
        long trialVersion = itemOf(owner.get("/api/v1/orders/" + orderId).body, first).get("rowVersion").asLong();
        owner.post(items + first + "/status", Map.of("status", "ALTERATION", "rowVersion", trialVersion))
                .expect(400);
        move(owner, orderId, first, "ALTERATION", "Loosen the waist");
        move(owner, orderId, first, "QUALITY_CHECK", null);
        move(owner, orderId, first, "READY", null);

        long secondVersion = itemOf(owner.get("/api/v1/orders/" + orderId).body, second).get("rowVersion").asLong();
        JsonNode cancelled = owner.post(items + second + "/cancel", Map.of("reason", "Customer changed mind",
                "rowVersion", secondVersion)).expect(200).body;
        assertThat(cancelled.get("status").asText()).isEqualTo("READY");
        assertThat(cancelled.get("totalAmount").decimalValue()).isEqualByComparingTo("800");

        owner.post("/api/v1/orders/" + orderId + "/payments", Map.of("amount", 900, "method", "CASH")).expect(422);
        assertThat(owner.code()).isEqualTo("PAYMENT_EXCEEDS_BALANCE");
        JsonNode paid = owner.post("/api/v1/orders/" + orderId + "/payments", Map.of("amount", 800,
                "method", "CASH")).expect(200).body;
        assertThat(paid.get("paymentStatus").asText()).isEqualTo("PAID");
        assertThat(paid.at("/payments/0/type").asText()).isEqualTo("FINAL");

        JsonNode delivered = move(owner, orderId, first, "DELIVERED", null);
        assertThat(delivered.get("status").asText()).isEqualTo("DELIVERED");
        owner.upload("/api/v1/orders/" + orderId + "/attachments", new MockMultipartFile("file", "late.png",
                "image/png", new byte[] {(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A}), Map.of()).expect(422);
        assertThat(owner.code()).isEqualTo("ORDER_CLOSED");
        owner.post("/api/v1/orders/" + orderId + "/cancel", Map.of("reason", "Late",
                "rowVersion", delivered.get("rowVersion").asLong())).expect(422);
        assertThat(owner.code()).isEqualTo("ORDER_HAS_DELIVERIES");

        JsonNode garment = owner.get(items + first).expect(200).body;
        assertThat(garment.get("history").findValuesAsText("toStatus")).containsExactly("RECEIVED", "CUTTING",
                "STITCHING", "TRIAL", "ALTERATION", "QUALITY_CHECK", "READY", "DELIVERED");
        assertThat(owner.get("/api/v1/dashboard/summary").body.at("/orders/activeOrders").isNumber()).isTrue();
    }

    @Test
    void draftOrdersAreValidatedOnConfirmationAndRolesAreEnforced() throws Exception {
        Client owner = owner();
        Client designer = staff(owner, "DESIGNER");
        Client tailor = staff(owner, "TAILOR");
        long customerId = createCustomer(owner, "9833344455");
        long blouse = garmentType(owner, "BLOUSE");
        long kurti = garmentType(owner, "KURTI");

        owner.post("/api/v1/orders", Map.of("customerId", customerId, "channel", "WALK_IN", "orderDate", day(0),
                "promisedDate", day(-1), "items", List.of(Map.of("garmentTypeId", blouse, "quantity", 1))))
                .expect(400);
        assertThat(owner.body.get("fieldErrors").findValuesAsText("code")).contains("BEFORE_ORDER_DATE");

        JsonNode draft = designer.post("/api/v1/orders", Map.of("customerId", customerId, "channel", "WALK_IN",
                "items", List.of(Map.of("garmentTypeId", blouse, "quantity", 1), simpleItem(kurti, 500))))
                .expect(201).body;
        assertThat(draft.get("status").asText()).isEqualTo("DRAFT");
        long orderId = draft.get("id").asLong();
        String base = "/api/v1/orders/" + orderId;
        designer.post(base + "/confirm", Map.of("rowVersion", draft.get("rowVersion").asLong())).expect(422);
        assertThat(designer.code()).isEqualTo("ORDER_INCOMPLETE");
        assertThat(designer.body.get("fieldErrors").findValuesAsText("field"))
                .contains("promisedDate", "items.1.unitPrice", "items.1.measurement");

        Map<String, Object> header = new HashMap<>(Map.of("channel", "WALK_IN", "priority", "URGENT",
                "orderDate", day(0), "promisedDate", day(7), "discountAmount", 900,
                "rowVersion", draft.get("rowVersion").asLong()));
        designer.put(base, header).expect(422);
        assertThat(designer.code()).isEqualTo("DISCOUNT_EXCEEDS_SUBTOTAL");
        header.put("discountAmount", 50);
        JsonNode updated = designer.put(base, header).expect(200).body;
        assertThat(updated.get("totalAmount").decimalValue()).isEqualByComparingTo("450");

        JsonNode trimmed = designer.delete(base + "/items/" + draft.at("/items/0/id").asLong()).expect(200).body;
        assertThat(trimmed.get("items")).hasSize(1);
        long rowVersion = trimmed.get("rowVersion").asLong();
        designer.post(base + "/confirm", Map.of("rowVersion", rowVersion,
                "advancePayment", Map.of("amount", 100, "method", "CASH"))).expect(403);
        JsonNode confirmed = designer.post(base + "/confirm", Map.of("rowVersion", rowVersion)).expect(200).body;
        assertThat(confirmed.get("status").asText()).isEqualTo("CONFIRMED");
        assertThat(confirmed.at("/items/0/dueDate").asText()).isEqualTo(day(7));
        designer.post(base + "/cancel", Map.of("reason", "x", "rowVersion", confirmed.get("rowVersion").asLong()))
                .expect(403);
        tailor.get("/api/v1/orders").expect(403);
        tailor.get(base).expect(403);

        JsonNode cancelled = owner.post(base + "/cancel", Map.of("reason", "Customer postponed",
                "rowVersion", confirmed.get("rowVersion").asLong())).expect(200).body;
        assertThat(cancelled.get("status").asText()).isEqualTo("CANCELLED");
        owner.post(base + "/payments", Map.of("amount", 10, "method", "CASH")).expect(422);
        assertThat(owner.code()).isEqualTo("PAYMENT_NOT_ALLOWED");
        JsonNode reopened = owner.post(base + "/reopen", Map.of("rowVersion", cancelled.get("rowVersion").asLong()))
                .expect(200).body;
        assertThat(reopened.get("status").asText()).isEqualTo("CONFIRMED");

        assertThat(owner.get("/api/v1/orders?customerId=" + customerId + "&status=OPEN").expect(200)
                .body.get("totalItems").asLong()).isEqualTo(1);
        owner.get("/api/v1/orders?sort=bogus").expect(400);

        // Garments of a cancelled order are no longer overdue anywhere.
        JsonNode late = owner.post("/api/v1/orders", Map.of("customerId", customerId, "channel", "WALK_IN",
                "orderDate", day(-10), "promisedDate", day(-3), "confirm", true,
                "items", List.of(simpleItem(kurti, 100)))).expect(201).body;
        assertThat(late.at("/items/0/overdue").asBoolean()).isTrue();
        long overdueBefore = owner.get("/api/v1/dashboard/summary").body.at("/orders/overdueGarments").asLong();
        JsonNode lateCancelled = owner.post("/api/v1/orders/" + late.get("id").asLong() + "/cancel",
                Map.of("reason", "Duplicate", "rowVersion", late.get("rowVersion").asLong())).expect(200).body;
        assertThat(lateCancelled.at("/items/0/overdue").asBoolean()).isFalse();
        assertThat(owner.get("/api/v1/dashboard/summary").body.at("/orders/overdueGarments").asLong())
                .isEqualTo(overdueBefore - 1);
    }

    @Test
    void draftMeasurementsCanBeReplacedAndDesignFilesAreValidated() throws Exception {
        Client owner = owner();
        long customerId = createCustomer(owner, "9844455566");
        long blouse = garmentType(owner, "BLOUSE");
        Map<String, Object> values = requiredLengths(owner, blouse);
        long profileId = profileWithVersion(owner, customerId, blouse, values);
        JsonNode draft = owner.post("/api/v1/orders", Map.of("customerId", customerId, "channel", "WALK_IN",
                "promisedDate", day(3), "items", List.of(Map.of("garmentTypeId", blouse, "quantity", 1,
                        "unitPrice", 1200, "measurement", Map.of("source", "PROFILE_VERSION",
                                "profileId", profileId))))).expect(201).body;
        long orderId = draft.get("id").asLong();
        long itemId = draft.at("/items/0/id").asLong();
        String item = "/api/v1/orders/" + orderId + "/items/" + itemId;

        Map<String, Object> adjusted = new LinkedHashMap<>(values);
        String key = values.keySet().iterator().next();
        adjusted.put(key, ((Number) values.get(key)).doubleValue() + 1.5);
        JsonNode replaced = owner.post(item + "/measurements/snapshot", Map.of("rowVersion",
                draft.at("/items/0/rowVersion").asLong(), "measurement", Map.of("source", "ORDER_ONLY",
                        "profileId", profileId, "versionNo", 1, "unit", "CM", "values", adjusted)))
                .expect(200).body;
        assertThat(replaced.at("/items/0/measurement/source").asText()).isEqualTo("ORDER_ONLY");
        assertThat(replaced.at("/items/0/measurement/profileId").asLong()).isEqualTo(profileId);
        Long kept = jdbc.queryForObject("SELECT count(*) FROM order_item_measurement_snapshots WHERE order_item_id = ?",
                Long.class, itemId);
        assertThat(kept).isEqualTo(1);
        assertThat(owner.get("/api/v1/measurement-profiles/" + profileId).body.at("/profile/latestVersionNo")
                .asInt()).isEqualTo(1);
        // A newer profile version is never offered for values that were adjusted for this order.
        owner.post("/api/v1/measurement-profiles/" + profileId + "/versions", Map.of("basedOnVersionNo", 1,
                "unit", "CM", "effectiveDate", day(0), "values", values)).expect(201);
        assertThat(owner.get(item).expect(200).body.at("/measurement/summary/profileLatestVersionNo").isMissingNode())
                .isTrue();

        long kurtiProfile = owner.post("/api/v1/customers/" + customerId + "/measurement-profiles",
                Map.of("garmentTypeId", garmentType(owner, "KURTI"), "label", "Kurti")).expect(201).body.get("id")
                .asLong();
        owner.post(item + "/measurements/snapshot", Map.of("rowVersion", replaced.at("/items/0/rowVersion").asLong(),
                "measurement", Map.of("source", "PROFILE_VERSION", "profileId", kurtiProfile))).expect(422);
        assertThat(owner.code()).isEqualTo("PROFILE_MISMATCH");

        byte[] png = {(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 13};
        JsonNode file = owner.upload("/api/v1/orders/" + orderId + "/attachments",
                new MockMultipartFile("file", "neckline.png", "image/png", png),
                Map.of("itemId", String.valueOf(itemId), "caption", "Neckline reference")).expect(201).body;
        MockHttpServletResponse content = owner.raw("/api/v1/orders/" + orderId + "/attachments/"
                + file.get("id").asLong() + "/content");
        assertThat(content.getStatus()).isEqualTo(200);
        assertThat(content.getContentType()).isEqualTo("image/png");
        assertThat(content.getContentAsByteArray()).isEqualTo(png);
        owner.upload("/api/v1/orders/" + orderId + "/attachments",
                new MockMultipartFile("file", "fake.png", "image/png", "<script>alert(1)</script>".getBytes()),
                Map.of()).expect(422);
        assertThat(owner.code()).isEqualTo("UNSUPPORTED_FILE_TYPE");
        owner.delete("/api/v1/orders/" + orderId + "/attachments/" + file.get("id").asLong()).expect(204);
        assertThat(owner.get("/api/v1/orders/" + orderId).body.get("attachments")).isEmpty();

        JsonNode confirmed = owner.post("/api/v1/orders/" + orderId + "/confirm",
                Map.of("rowVersion", owner.get("/api/v1/orders/" + orderId).body.get("rowVersion").asLong()))
                .expect(200).body;
        owner.post(item + "/measurements/snapshot", Map.of("rowVersion", confirmed.at("/items/0/rowVersion").asLong(),
                "measurement", Map.of("source", "PROFILE_VERSION", "profileId", profileId))).expect(200);
        Long history = jdbc.queryForObject(
                "SELECT count(*) FROM order_item_measurement_snapshots WHERE order_item_id = ?", Long.class, itemId);
        assertThat(history).as("confirmed orders keep superseded snapshots").isEqualTo(2);
        List<String> previous = new ArrayList<>(owner.get(item).expect(200).body.get("previousMeasurements")
                .findValuesAsText("source"));
        assertThat(previous).containsExactly("ORDER_ONLY");
    }

    // ------------------------------------------------------------------ production (Phase 3)

    private static long id(Client c) throws Exception {
        return c.get("/api/v1/auth/me").expect(200).body.get("id").asLong();
    }

    private JsonNode confirmedOrder(Client owner, String mobile, List<Map<String, Object>> items) throws Exception {
        long customerId = createCustomer(owner, mobile);
        return owner.post("/api/v1/orders", Map.of("customerId", customerId, "channel", "WALK_IN",
                "promisedDate", day(12), "confirm", true, "items", items)).expect(201).body;
    }

    private JsonNode createTask(Client c, long itemId, String type, Long assigneeId) throws Exception {
        Map<String, Object> body = new HashMap<>(Map.of("orderItemId", itemId, "type", type));
        if (assigneeId != null) {
            body.put("assigneeId", assigneeId);
        }
        return c.post("/api/v1/production/tasks", body).body;
    }

    private JsonNode taskStatus(Client c, JsonNode task, String status, String note) throws Exception {
        Map<String, Object> body = new HashMap<>(Map.of("status", status, "rowVersion",
                task.get("rowVersion").asLong()));
        if (note != null) {
            body.put("note", note);
        }
        return c.patch("/api/v1/production/tasks/" + task.get("id").asLong() + "/status", body).body;
    }

    private JsonNode garment(Client c, long orderId, long itemId) throws Exception {
        return itemOf(c.get("/api/v1/orders/" + orderId).expect(200).body, itemId);
    }

    @Test
    void tasksAreAssignedSequencedAndVisibleOnlyToTheirTailor() throws Exception {
        Client owner = owner();
        Client tailor = staff(owner, "TAILOR");
        Client other = staff(owner, "TAILOR");
        Client designer = staff(owner, "DESIGNER");
        long tailorId = id(tailor);
        long otherId = id(other);
        long blouse = garmentType(owner, "BLOUSE");
        long dress = garmentType(owner, "DRESS");
        JsonNode order = confirmedOrder(owner, "9855566677",
                List.of(simpleItem(blouse, 1500), simpleItem(dress, 2500)));
        long orderId = order.get("id").asLong();
        long itemId = order.at("/items/0/id").asLong();
        long dressId = order.at("/items/1/id").asLong();

        assertThat(owner.get("/api/v1/production/workload").expect(200).body.findValuesAsText("fullName"))
                .contains("Staff TAILOR");
        createTask(tailor, itemId, "CUTTING", tailorId);
        assertThat(tailor.status).isEqualTo(403);
        createTask(owner, itemId, "CUTTING", id(designer));
        assertThat(owner.status).isEqualTo(400);
        assertThat(owner.body.get("fieldErrors").findValuesAsText("code")).contains("NOT_ASSIGNABLE");

        JsonNode cutting = createTask(owner, itemId, "CUTTING", tailorId);
        assertThat(owner.status).isEqualTo(201);
        assertThat(cutting.get("status").asText()).isEqualTo("PENDING");
        assertThat(cutting.get("assigneeName").asText()).isEqualTo("Staff TAILOR");
        assertThat(cutting.get("dueDate").asText()).isEqualTo(day(12));
        createTask(owner, itemId, "CUTTING", null);
        assertThat(owner.code()).isEqualTo("TASK_ALREADY_OPEN");
        JsonNode stitching = createTask(designer, itemId, "STITCHING", otherId);
        assertThat(designer.status).isEqualTo(201);
        JsonNode dressTask = createTask(owner, dressId, "CUTTING", null);

        // Stitching can't start before the garment has been cut.
        taskStatus(other, stitching, "IN_PROGRESS", null);
        assertThat(other.code()).isEqualTo("TASK_OUT_OF_SEQUENCE");
        // Tailors see only their own work, without customer names or prices (AC-07).
        tailor.get("/api/v1/orders/" + orderId).expect(403);
        tailor.get("/api/v1/production/board").expect(403);
        tailor.get("/api/v1/production/tasks").expect(403);
        JsonNode mine = tailor.get("/api/v1/production/my-work").expect(200).body;
        assertThat(mine.findValuesAsText("id")).containsExactly(cutting.get("id").asText());
        assertThat(mine.get(0).at("/garment/customerCode").asText()).startsWith("TNK-C");
        assertThat(mine.get(0).at("/garment/customerName").isMissingNode()).isTrue();
        taskStatus(other, cutting, "IN_PROGRESS", null);
        assertThat(other.status).isEqualTo(404);
        other.get("/api/v1/production/my-work/tasks/" + cutting.get("id").asLong()).expect(404);
        taskStatus(tailor, cutting, "CANCELLED", "Not needed");
        assertThat(tailor.status).isEqualTo(403);

        // Starting the cutting task moves the garment into Cutting.
        JsonNode started = taskStatus(tailor, cutting, "IN_PROGRESS", null);
        assertThat(tailor.status).isEqualTo(200);
        assertThat(started.get("startedAt").isTextual()).isTrue();
        assertThat(garment(owner, orderId, itemId).get("status").asText()).isEqualTo("CUTTING");
        long garmentVersion = garment(owner, orderId, itemId).get("rowVersion").asLong();
        owner.post("/api/v1/orders/" + orderId + "/items/" + itemId + "/status",
                Map.of("status", "STITCHING", "rowVersion", garmentVersion)).expect(422);
        assertThat(owner.code()).isEqualTo("TASK_OPEN");

        JsonNode held = taskStatus(tailor, started, "ON_HOLD", null);
        assertThat(tailor.status).isEqualTo(400);
        held = taskStatus(tailor, started, "ON_HOLD", "Waiting for lining fabric");
        assertThat(held.get("status").asText()).isEqualTo("ON_HOLD");
        JsonNode resumed = taskStatus(tailor, held, "IN_PROGRESS", null);
        JsonNode done = taskStatus(tailor, resumed, "DONE", "Cut as per job card");
        assertThat(done.get("completedAt").isTextual()).isTrue();
        assertThat(done.get("nextStatuses")).isEmpty();

        JsonNode stitchingStarted = taskStatus(other, stitching, "IN_PROGRESS", null);
        assertThat(other.status).isEqualTo(200);
        JsonNode garmentNow = garment(owner, orderId, itemId);
        assertThat(garmentNow.get("status").asText()).isEqualTo("STITCHING");

        JsonNode job = other.get("/api/v1/production/my-work/tasks/" + stitching.get("id").asLong()).expect(200).body;
        assertThat(job.at("/task/type").asText()).isEqualTo("STITCHING");
        assertThat(job.get("measurementsNotRequired").asBoolean()).isTrue();
        assertThat(job.toString()).doesNotContain("unitPrice", "lineTotal", "totalAmount", "balanceDue");

        tailor.get("/api/v1/production/tailors/" + tailorId + "/workload").expect(200);
        tailor.get("/api/v1/production/tailors/" + otherId + "/workload").expect(403);
        JsonNode load = owner.get("/api/v1/production/tailors/" + otherId + "/workload").expect(200).body;
        assertThat(load.at("/summary/inProgress").asInt()).isEqualTo(1);

        JsonNode board = owner.get("/api/v1/production/board?q=" + order.get("orderNumber").asText())
                .expect(200).body;
        JsonNode stitchingColumn = board.get("columns").findParents("stage").stream()
                .filter(c -> c.get("stage").asText().equals("STITCHING")).findFirst().orElseThrow();
        assertThat(stitchingColumn.at("/cards/0/openTasks/0/assigneeName").asText()).isEqualTo("Staff TAILOR");
        assertThat(board.get("columns").findValuesAsText("stage")).doesNotContain("EMBROIDERY");

        // Reassignment keeps history; an in-progress task can't be left without a tailor.
        JsonNode reassigned = owner.put("/api/v1/production/tasks/" + stitching.get("id").asLong() + "/assign",
                Map.of("assigneeId", tailorId, "note", "Other tailor is on leave",
                        "rowVersion", stitchingStarted.get("rowVersion").asLong())).expect(200).body;
        assertThat(reassigned.get("assigneeId").asLong()).isEqualTo(tailorId);
        Map<String, Object> unassign = new HashMap<>();
        unassign.put("assigneeId", null);
        unassign.put("rowVersion", reassigned.get("rowVersion").asLong());
        owner.put("/api/v1/production/tasks/" + stitching.get("id").asLong() + "/assign", unassign).expect(422);
        assertThat(owner.code()).isEqualTo("TASK_STARTED");

        JsonNode production = owner.get("/api/v1/orders/" + orderId + "/items/" + itemId + "/production")
                .expect(200).body;
        assertThat(production.get("events").findValuesAsText("type"))
                .contains("CREATED", "ASSIGNED", "STATUS_CHANGED");
        assertThat(production.get("plannableTypes").toString())
                .doesNotContain("CUTTING", "STITCHING", "EMBROIDERY", "ALTERATION").contains("FINISHING");
        createTask(owner, itemId, "CUTTING", null);
        assertThat(owner.code()).isEqualTo("TASK_OUT_OF_SEQUENCE");
        assertThatThrownBy(() -> jdbc.update("UPDATE production_task_events SET note = 'x'"))
                .hasMessageContaining("immutable");

        // Cancelling a garment cancels its open tasks.
        long dressVersion = garment(owner, orderId, dressId).get("rowVersion").asLong();
        owner.post("/api/v1/orders/" + orderId + "/items/" + dressId + "/cancel",
                Map.of("reason", "Customer dropped the dress", "rowVersion", dressVersion)).expect(200);
        JsonNode cancelled = owner.get("/api/v1/production/tasks?status=CANCELLED&itemId=" + dressId)
                .expect(200).body;
        assertThat(cancelled.get("items").findValuesAsText("id")).containsExactly(dressTask.get("id").asText());

        JsonNode timeline = owner.get("/api/v1/orders/" + orderId + "/timeline").expect(200).body;
        assertThat(timeline.get("items").findValuesAsText("action")).contains("PRODUCTION_TASK_CREATED",
                "PRODUCTION_TASK_ASSIGNED", "PRODUCTION_TASK_STATUS_CHANGED");
        assertThat(tailor.get("/api/v1/dashboard/summary").expect(200).body.at("/myWork/inProgress").asInt())
                .isEqualTo(1);
        assertThat(tailor.get("/api/v1/dashboard/summary").body.has("production")).isFalse();
    }

    @Test
    void trialsAlterationsAndQualityChecksDriveTheGarmentLifecycle() throws Exception {
        Client owner = owner();
        Client tailor = staff(owner, "TAILOR");
        long tailorId = id(tailor);
        JsonNode order = confirmedOrder(owner, "9866677788", List.of(simpleItem(garmentType(owner, "KURTI"), 1800)));
        long orderId = order.get("id").asLong();
        long itemId = order.at("/items/0/id").asLong();
        String item = "/api/v1/orders/" + orderId + "/items/" + itemId;
        move(owner, orderId, itemId, "CUTTING", null);
        move(owner, orderId, itemId, "STITCHING", null);

        String at = day(2) + "T16:30:00";
        JsonNode scheduled = owner.post(item + "/trials", Map.of("scheduledAt", at, "notes", "Bring heels"))
                .expect(201).body;
        JsonNode trial = scheduled.get("trials").get(0);
        assertThat(trial.get("status").asText()).isEqualTo("SCHEDULED");
        owner.post(item + "/trials", Map.of("scheduledAt", at)).expect(422);
        assertThat(owner.code()).isEqualTo("TRIAL_ALREADY_SCHEDULED");
        owner.post(item + "/trials/" + trial.get("id").asLong() + "/result", Map.of("outcome", "APPROVED",
                "rowVersion", trial.get("rowVersion").asLong())).expect(422);
        assertThat(owner.code()).isEqualTo("TRIAL_NOT_IN_PROGRESS");
        JsonNode calendar = owner.get("/api/v1/production/trials?from=" + day(0) + "&to=" + day(7)).expect(200).body;
        assertThat(calendar.findValuesAsText("garmentCode")).contains(order.at("/items/0/garmentCode").asText());

        move(owner, orderId, itemId, "TRIAL", null);
        owner.post(item + "/trials/" + trial.get("id").asLong() + "/result", Map.of("outcome", "ALTERATION_NEEDED",
                "rowVersion", trial.get("rowVersion").asLong())).expect(400);
        JsonNode afterTrial = owner.post(item + "/trials/" + trial.get("id").asLong() + "/result",
                Map.of("outcome", "ALTERATION_NEEDED", "feedback", "Waist is loose by an inch",
                        "alteration", Map.of("instructions", "Take in the waist 1 inch", "dueDate", day(4),
                                "assigneeId", tailorId),
                        "retrialAt", day(5) + "T11:00:00", "rowVersion", trial.get("rowVersion").asLong()))
                .expect(200).body;
        assertThat(garment(owner, orderId, itemId).get("status").asText()).isEqualTo("ALTERATION");
        JsonNode alteration = afterTrial.get("alterations").get(0);
        assertThat(alteration.get("source").asText()).isEqualTo("TRIAL");
        assertThat(alteration.get("status").asText()).isEqualTo("OPEN");
        assertThat(alteration.get("trialId").asLong()).isEqualTo(trial.get("id").asLong());
        assertThat(alteration.get("assigneeName").asText()).isEqualTo("Staff TAILOR");
        assertThat(afterTrial.get("trials").findParents("trialNo").stream().map(t -> t.get("status").asText()))
                .containsExactly("COMPLETED", "SCHEDULED");

        long version = garment(owner, orderId, itemId).get("rowVersion").asLong();
        owner.post(item + "/status", Map.of("status", "TRIAL", "rowVersion", version)).expect(422);
        assertThat(owner.code()).isEqualTo("TASK_OPEN");
        JsonNode altTask = tailor.get("/api/v1/production/my-work").expect(200).body.get(0);
        assertThat(altTask.get("type").asText()).isEqualTo("ALTERATION");
        JsonNode job = tailor.get("/api/v1/production/my-work/tasks/" + altTask.get("id").asLong()).expect(200).body;
        assertThat(job.at("/alteration/reason").asText()).isEqualTo("Waist is loose by an inch");
        JsonNode working = taskStatus(tailor, altTask, "IN_PROGRESS", null);
        taskStatus(tailor, working, "DONE", null);
        move(owner, orderId, itemId, "TRIAL", "Re-trial");
        JsonNode production = owner.get(item + "/production").expect(200).body;
        assertThat(production.at("/alterations/0/status").asText()).isEqualTo("DONE");

        JsonNode retrial = production.get("trials").get(1);
        owner.post(item + "/trials/" + retrial.get("id").asLong() + "/result", Map.of("outcome", "APPROVED",
                "feedback", "Fits well", "rowVersion", retrial.get("rowVersion").asLong())).expect(200);
        assertThat(garment(owner, orderId, itemId).get("status").asText()).isEqualTo("QUALITY_CHECK");

        long qcVersion = garment(owner, orderId, itemId).get("rowVersion").asLong();
        List<Map<String, Object>> checklist = List.of(Map.of("label", "Seams finished", "passed", true),
                Map.of("label", "No loose threads", "passed", false));
        owner.post(item + "/quality-checks", Map.of("result", "PASS", "checklist", checklist,
                "itemRowVersion", qcVersion)).expect(422);
        assertThat(owner.code()).isEqualTo("QC_CHECKLIST_FAILED");
        owner.post(item + "/quality-checks", Map.of("result", "FAIL", "checklist", checklist,
                "itemRowVersion", qcVersion)).expect(400);
        JsonNode failed = owner.post(item + "/quality-checks", Map.of("result", "FAIL", "checklist", checklist,
                "defects", "Loose threads at the hem", "itemRowVersion", qcVersion)).expect(201).body;
        assertThat(garment(owner, orderId, itemId).get("status").asText()).isEqualTo("ALTERATION");
        assertThat(failed.at("/qualityChecks/0/result").asText()).isEqualTo("FAIL");
        assertThat(failed.at("/alterations/1/source").asText()).isEqualTo("QUALITY_CHECK");
        assertThat(failed.at("/alterations/1/qualityCheckId").asLong())
                .isEqualTo(failed.at("/qualityChecks/0/id").asLong());

        // Plain status changes out of Quality check are recorded as inspections too.
        move(owner, orderId, itemId, "QUALITY_CHECK", null);
        move(owner, orderId, itemId, "READY", "All good");
        JsonNode checks = owner.get(item + "/production").expect(200).body.get("qualityChecks");
        assertThat(checks.findValuesAsText("result")).containsExactly("FAIL", "PASS");
        assertThat(checks.get(1).get("reviewerName").asText()).isEqualTo("Test Owner");
        assertThatThrownBy(() -> jdbc.update("DELETE FROM quality_checks WHERE order_item_id = ?", itemId))
                .hasMessageContaining("immutable");

        JsonNode requested = owner.post(item + "/alterations", Map.of("reason", "Customer wants shorter sleeves",
                "itemRowVersion", garment(owner, orderId, itemId).get("rowVersion").asLong())).expect(201).body;
        assertThat(requested.at("/alterations/2/source").asText()).isEqualTo("REQUEST");
        owner.post(item + "/alterations", Map.of("reason", "Again",
                "itemRowVersion", garment(owner, orderId, itemId).get("rowVersion").asLong())).expect(422);
        assertThat(owner.code()).isEqualTo("ALTERATION_ALREADY_OPEN");

        JsonNode timeline = owner.get("/api/v1/orders/" + orderId + "/timeline").expect(200).body;
        assertThat(timeline.get("items").findValuesAsText("action")).contains("TRIAL_SCHEDULED",
                "TRIAL_RESULT_RECORDED", "QUALITY_CHECK_RECORDED", "ALTERATION_CREATED");
        JsonNode kpis = owner.get("/api/v1/dashboard/summary").expect(200).body.get("production");
        assertThat(kpis.get("garmentsByStage").findValuesAsText("stage")).contains("ALTERATION", "READY");
    }

    @Test
    void openWorkCannotOutliveTheGarment() throws Exception {
        Client owner = owner();
        Client tailor = staff(owner, "TAILOR");
        JsonNode order = confirmedOrder(owner, "9888899900", List.of(simpleItem(garmentType(owner, "BLOUSE"), 1200)));
        long orderId = order.get("id").asLong();
        long itemId = order.at("/items/0/id").asLong();
        String item = "/api/v1/orders/" + orderId + "/items/" + itemId;

        // Work that could never start is not offered and is rejected.
        assertThat(owner.get(item + "/production").expect(200).body.get("plannableTypes").toString())
                .doesNotContain("ALTERATION");
        createTask(owner, itemId, "ALTERATION", null);
        assertThat(owner.code()).isEqualTo("TASK_OUT_OF_SEQUENCE");
        JsonNode finishing = createTask(owner, itemId, "FINISHING", id(tailor));
        assertThat(owner.status).isEqualTo(201);

        // A plain move out of Trial records the booked fitting's outcome.
        move(owner, orderId, itemId, "CUTTING", null);
        move(owner, orderId, itemId, "STITCHING", null);
        owner.post(item + "/trials", Map.of("scheduledAt", day(1) + "T10:00:00")).expect(201);
        move(owner, orderId, itemId, "TRIAL", null);
        move(owner, orderId, itemId, "QUALITY_CHECK", "Fits well");
        JsonNode fitted = owner.get(item + "/production").expect(200).body.at("/trials/0");
        assertThat(fitted.get("status").asText()).isEqualTo("COMPLETED");
        assertThat(fitted.get("outcome").asText()).isEqualTo("APPROVED");
        assertThat(fitted.get("feedback").asText()).isEqualTo("Fits well");

        // Ready needs every task finished; booked trials are cancelled once the garment is ready.
        owner.post(item + "/trials", Map.of("scheduledAt", day(2) + "T10:00:00")).expect(201);
        long version = garment(owner, orderId, itemId).get("rowVersion").asLong();
        owner.post(item + "/status", Map.of("status", "READY", "rowVersion", version)).expect(422);
        assertThat(owner.code()).isEqualTo("TASK_OPEN");
        taskStatus(owner, finishing, "CANCELLED", "Not needed after all");
        assertThat(owner.status).isEqualTo(200);
        move(owner, orderId, itemId, "READY", null);
        JsonNode trials = owner.get(item + "/production").expect(200).body.get("trials");
        assertThat(trials.findParents("trialNo").stream().map(t -> t.get("status").asText()))
                .containsExactly("COMPLETED", "CANCELLED");

        // Long alteration instructions are kept on both the alteration and its task.
        String instructions = "Take in the side seams evenly. ".repeat(50).strip();
        assertThat(instructions.length()).isGreaterThan(1000);
        JsonNode altered = owner.post(item + "/alterations", Map.of("reason", "Customer lost weight",
                "instructions", instructions, "assigneeId", id(tailor),
                "itemRowVersion", garment(owner, orderId, itemId).get("rowVersion").asLong())).expect(201).body;
        assertThat(altered.at("/alterations/0/instructions").asText()).isEqualTo(instructions);
        JsonNode task = altered.get("tasks").findParents("type").stream()
                .filter(t -> t.get("type").asText().equals("ALTERATION")).findFirst().orElseThrow();
        assertThat(task.get("instructions").asText()).isEqualTo(instructions);
    }

    @Test
    void optionalStagesCanBeSwitchedOnAndOff() throws Exception {
        Client owner = owner();
        Client designer = staff(owner, "DESIGNER");
        JsonNode stages = owner.get("/api/v1/production/stages").expect(200).body;
        JsonNode embroidery = stages.findParents("code").stream()
                .filter(s -> s.get("code").asText().equals("EMBROIDERY")).findFirst().orElseThrow();
        JsonNode trialStage = stages.findParents("code").stream()
                .filter(s -> s.get("code").asText().equals("TRIAL")).findFirst().orElseThrow();
        assertThat(embroidery.get("enabled").asBoolean()).isFalse();
        owner.put("/api/v1/production/stages/RECEIVED", Map.of("enabled", false, "rowVersion", 0)).expect(422);
        assertThat(owner.code()).isEqualTo("STAGE_REQUIRED");
        designer.put("/api/v1/production/stages/EMBROIDERY", Map.of("enabled", true,
                "rowVersion", embroidery.get("rowVersion").asLong())).expect(403);

        JsonNode order = confirmedOrder(owner, "9877788899",
                List.of(simpleItem(garmentType(owner, "LEHENGA"), 9000)));
        long orderId = order.get("id").asLong();
        long itemId = order.at("/items/0/id").asLong();
        move(owner, orderId, itemId, "CUTTING", null);
        assertThat(garment(owner, orderId, itemId).get("nextStatuses").toString()).doesNotContain("EMBROIDERY");

        JsonNode enabled = owner.put("/api/v1/production/stages/EMBROIDERY", Map.of("enabled", true,
                "rowVersion", embroidery.get("rowVersion").asLong())).expect(200).body;
        JsonNode trialOff = null;
        try {
            assertThat(garment(owner, orderId, itemId).get("nextStatuses").toString()).contains("EMBROIDERY");
            JsonNode embroideryTask = createTask(owner, itemId, "EMBROIDERY", null);
            assertThat(owner.status).isEqualTo(201);
            move(owner, orderId, itemId, "EMBROIDERY", "Maggam work by the vendor");
            trialOff = owner.put("/api/v1/production/stages/TRIAL", Map.of("enabled", false,
                    "rowVersion", trialStage.get("rowVersion").asLong())).expect(200).body;
            long version = garment(owner, orderId, itemId).get("rowVersion").asLong();
            owner.post("/api/v1/orders/" + orderId + "/items/" + itemId + "/status",
                    Map.of("status", "TRIAL", "rowVersion", version)).expect(422);
            assertThat(owner.code()).isEqualTo("STAGE_DISABLED");
            owner.post("/api/v1/orders/" + orderId + "/items/" + itemId + "/trials",
                    Map.of("scheduledAt", day(3) + "T10:00:00")).expect(422);
            assertThat(owner.code()).isEqualTo("STAGE_DISABLED");
            owner.post("/api/v1/orders/" + orderId + "/items/" + itemId + "/status",
                    Map.of("status", "QUALITY_CHECK", "rowVersion", version)).expect(422);
            assertThat(owner.code()).isEqualTo("TASK_OPEN");
            taskStatus(owner, embroideryTask, "CANCELLED", "Vendor finished it without a task");
            assertThat(owner.status).isEqualTo(200);
            move(owner, orderId, itemId, "QUALITY_CHECK", null);
        } finally {
            if (trialOff != null) {
                owner.put("/api/v1/production/stages/TRIAL", Map.of("enabled", true,
                        "rowVersion", trialOff.get("rowVersion").asLong())).expect(200);
            }
            owner.put("/api/v1/production/stages/EMBROIDERY", Map.of("enabled", false,
                    "rowVersion", enabled.get("rowVersion").asLong())).expect(200);
        }
    }

    // ------------------------------------------------------------------ inventory and notifications (Phase 5)

    private JsonNode stockItem(Client c, String sku, String unit, Object reorderLevel) throws Exception {
        return c.post("/api/v1/inventory/items", Map.of("sku", sku, "name", "Raw silk " + sku, "category", "FABRIC",
                "unit", unit, "reorderLevel", reorderLevel)).body;
    }

    private long supplier(Client c, String name) throws Exception {
        return c.post("/api/v1/inventory/suppliers", Map.of("name", name)).expect(201).body.get("id").asLong();
    }

    private void receive(Client c, long supplierId, long itemId, Object quantity) throws Exception {
        c.post("/api/v1/inventory/receipts", Map.of("supplierId", supplierId, "receivedDate", day(0),
                "lines", List.of(Map.of("itemId", itemId, "quantity", quantity)))).expect(201);
    }

    private static List<String> keys(JsonNode feed) {
        return feed.get("items").findValuesAsText("key");
    }

    private static JsonNode notification(JsonNode feed, String keyPrefix) {
        for (JsonNode n : feed.get("items")) {
            if (n.get("key").asText().startsWith(keyPrefix)) {
                return n;
            }
        }
        return null;
    }

    @Test
    void stockChangesOnlyThroughMovementsAndCostsAreRestricted() throws Exception {
        Client owner = owner();
        Client designer = staff(owner, "DESIGNER");
        Client tailor = staff(owner, "TAILOR");
        String tag = unique();

        long supplierId = supplier(owner, "Kanchi Textiles " + tag);
        owner.post("/api/v1/inventory/suppliers", Map.of("name", "KANCHI TEXTILES " + tag)).expect(409);
        assertThat(owner.code()).isEqualTo("SUPPLIER_EXISTS");

        JsonNode item = stockItem(owner, "silk-" + tag, "METRE", 5);
        assertThat(owner.status).isEqualTo(201);
        assertThat(item.get("sku").asText()).isEqualTo(("silk-" + tag).toUpperCase());
        assertThat(item.get("lowStock").asBoolean()).isTrue();
        long itemId = item.get("id").asLong();
        String path = "/api/v1/inventory/items/" + itemId;
        stockItem(owner, "SILK-" + tag, "METRE", 0);
        assertThat(owner.code()).isEqualTo("SKU_EXISTS");
        stockItem(owner, "BTN-" + tag, "PIECE", 1.5);
        assertThat(owner.body.get("fieldErrors").findValuesAsText("code")).contains("WHOLE_NUMBER");

        Map<String, Object> bill = Map.of("supplierId", supplierId, "billNumber", "B-17", "receivedDate", day(0),
                "lines", List.of(Map.of("itemId", itemId, "quantity", 10, "unitCost", 100),
                        Map.of("itemId", itemId, "quantity", 2.5, "unitCost", 80)));
        JsonNode receipt = owner.post("/api/v1/inventory/receipts", bill).expect(201).body;
        assertThat(receipt.get("totalCost").decimalValue()).isEqualByComparingTo("1200");
        owner.post("/api/v1/inventory/receipts", bill).expect(409);
        assertThat(owner.code()).isEqualTo("BILL_ALREADY_RECORDED");
        JsonNode stocked = owner.get(path).expect(200).body;
        assertThat(stocked.get("stockQuantity").decimalValue()).isEqualByComparingTo("12.5");
        assertThat(stocked.get("lowStock").asBoolean()).isFalse();
        assertThat(owner.get("/api/v1/inventory/receipts?supplierId=" + supplierId).expect(200).body
                .at("/items/0/lines").size()).isEqualTo(2);

        JsonNode order = confirmedOrder(owner, "9844411122",
                List.of(simpleItem(garmentType(owner, "BLOUSE"), 1500)));
        String garmentCode = order.at("/items/0/garmentCode").asText();
        owner.post(path + "/consumption", Map.of("quantity", 1, "garmentCode", "TN-1999-00001-01")).expect(400);
        owner.post(path + "/consumption", Map.of("quantity", 8, "garmentCode", garmentCode.toLowerCase()))
                .expect(200);
        assertThat(owner.body.get("lowStock").asBoolean()).isTrue();
        owner.post(path + "/consumption", Map.of("quantity", 10)).expect(422);
        assertThat(owner.code()).isEqualTo("INSUFFICIENT_STOCK");
        owner.post(path + "/adjustments", Map.of("change", 0, "reason", "Count")).expect(400);
        owner.post(path + "/adjustments", Map.of("change", -0.5, "reason", "Damaged end")).expect(200);
        assertThat(owner.body.get("stockQuantity").decimalValue()).isEqualByComparingTo("4");

        Map<String, Object> edit = new HashMap<>(Map.of("sku", "SILK-" + tag, "name", "Raw silk", "category",
                "FABRIC", "unit", "PIECE", "reorderLevel", 5, "rowVersion", owner.body.get("rowVersion").asLong()));
        owner.put(path, edit).expect(422);
        assertThat(owner.code()).isEqualTo("UNIT_LOCKED");
        edit.put("unit", "METRE");
        owner.put(path, edit).expect(200);
        owner.put(path, edit).expect(409);

        JsonNode history = owner.get(path + "/transactions").expect(200).body;
        assertThat(history.get("items").findValuesAsText("type"))
                .containsExactly("ADJUSTMENT", "CONSUMPTION", "RECEIPT", "RECEIPT");
        assertThat(history.at("/items/1/garmentCode").asText()).isEqualTo(garmentCode);
        assertThat(history.at("/items/3/unitCost").decimalValue()).isEqualByComparingTo("100");
        JsonNode viewOnly = designer.get(path + "/transactions").expect(200).body;
        assertThat(viewOnly.get("items").findValues("unitCost")).isEmpty();
        designer.post(path + "/consumption", Map.of("quantity", 1)).expect(403);
        designer.get("/api/v1/inventory/receipts").expect(403);
        tailor.get("/api/v1/inventory/items").expect(403);

        assertThatThrownBy(() -> jdbc.update("DELETE FROM inventory_transactions WHERE item_id = ?", itemId))
                .hasMessageContaining("immutable");
    }

    @Test
    void notificationsFollowPermissionsAndKeepPerUserReadState() throws Exception {
        Client owner = owner();
        Client tailor = staff(owner, "TAILOR");
        Client designer = staff(owner, "DESIGNER");
        String tag = unique();

        long customerId = createCustomer(owner, "9833322211");
        JsonNode order = owner.post("/api/v1/orders", Map.of("customerId", customerId, "channel", "WALK_IN",
                "orderDate", day(-10), "promisedDate", day(-1), "confirm", true,
                "items", List.of(simpleItem(garmentType(owner, "BLOUSE"), 1500)))).expect(201).body;
        long orderId = order.get("id").asLong();
        long garmentId = order.at("/items/0/id").asLong();
        long taskId = createTask(owner, garmentId, "CUTTING", id(tailor)).get("id").asLong();
        long itemId = stockItem(owner, "ZIP-" + tag, "PIECE", 3).get("id").asLong();

        String overdueGarment = "GARMENT_OVERDUE:" + garmentId + ":";
        String overdueTask = "TASK_OVERDUE:" + taskId + ":";
        String lowStock = "LOW_STOCK:" + itemId + ":";
        JsonNode feed = owner.get("/api/v1/notifications").expect(200).body;
        assertThat(notification(feed, overdueGarment)).isNotNull();
        assertThat(notification(feed, lowStock).get("title").asText()).isEqualTo("Out of stock");
        assertThat(notification(feed, overdueTask)).isNull();

        JsonNode mine = tailor.get("/api/v1/notifications").expect(200).body;
        assertThat(keys(mine)).hasSize(1).allMatch(k -> k.startsWith(overdueTask));
        assertThat(mine.at("/items/0/message").asText()).doesNotContain("Anitha");
        assertThat(mine.at("/items/0/href").asText()).isEqualTo("/my-work/" + taskId);
        assertThat(notification(designer.get("/api/v1/notifications").expect(200).body, lowStock)).isNotNull();

        String key = notification(feed, overdueGarment).get("key").asText();
        long unread = feed.get("unreadCount").asLong();
        // A key the user can't see is ignored.
        tailor.post("/api/v1/notifications/read", Map.of("keys", List.of(key))).expect(204);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM notification_reads WHERE staff_id = ?", Long.class,
                id(tailor))).isZero();
        owner.post("/api/v1/notifications/read", Map.of("keys", List.of(key))).expect(204);
        JsonNode after = owner.get("/api/v1/notifications").expect(200).body;
        assertThat(notification(after, overdueGarment).get("read").asBoolean()).isTrue();
        assertThat(after.get("unreadCount").asLong()).isEqualTo(unread - 1);
        assertThat(notification(designer.get("/api/v1/notifications").body, overdueGarment).get("read").asBoolean())
                .isFalse();
        owner.post("/api/v1/notifications/read-all", null).expect(204);
        assertThat(owner.get("/api/v1/notifications").body.get("unreadCount").asLong()).isZero();

        // Restocking resolves the alert; running low again raises a new, unread one.
        long supplierId = supplier(owner, "Trims " + tag);
        receive(owner, supplierId, itemId, 10);
        assertThat(notification(owner.get("/api/v1/notifications").body, lowStock)).isNull();
        owner.post("/api/v1/inventory/items/" + itemId + "/consumption", Map.of("quantity", 8)).expect(200);
        assertThat(notification(owner.get("/api/v1/notifications").body, lowStock).get("read").asBoolean())
                .isFalse();

        // A late task on a garment that isn't overdue yet is delayed work for managers, not yet for the garment.
        long laterCustomer = createCustomer(owner, "9833322212");
        JsonNode later = owner.post("/api/v1/orders", Map.of("customerId", laterCustomer, "channel", "WALK_IN",
                "promisedDate", day(5), "confirm", true,
                "items", List.of(simpleItem(garmentType(owner, "BLOUSE"), 900)))).expect(201).body;
        long lateTask = createTask(owner, later.at("/items/0/id").asLong(), "CUTTING", id(tailor)).get("id").asLong();
        jdbc.update("UPDATE production_tasks SET due_date = ? WHERE id = ?",
                java.sql.Date.valueOf(day(-1)), lateTask);
        assertThat(notification(designer.get("/api/v1/notifications").body, "WORK_DELAYED:" + lateTask + ":"))
                .isNotNull();
        assertThat(notification(tailor.get("/api/v1/notifications").body, "TASK_OVERDUE:" + lateTask + ":"))
                .isNotNull();
        taskStatus(owner, owner.get("/api/v1/production/tasks?itemId=" + later.at("/items/0/id").asLong()).body
                .at("/items/0"), "CANCELLED", "Test clean-up");

        // A finished, unpaid order raises ready and payment alerts; the garment alert is resolved.
        String item = "/api/v1/orders/" + orderId + "/items/" + garmentId;
        taskStatus(owner, owner.get("/api/v1/production/tasks?itemId=" + garmentId).body.at("/items/0"),
                "CANCELLED", "Ready-cut fabric");
        assertThat(owner.status).isEqualTo(200);
        move(owner, orderId, garmentId, "CUTTING", null);
        move(owner, orderId, garmentId, "STITCHING", null);
        move(owner, orderId, garmentId, "QUALITY_CHECK", null);
        owner.post(item + "/quality-checks", Map.of("result", "PASS", "checklist",
                List.of(Map.of("label", "Seams finished", "passed", true)), "itemRowVersion",
                garment(owner, orderId, garmentId).get("rowVersion").asLong())).expect(201);
        JsonNode ready = owner.get("/api/v1/notifications").body;
        assertThat(notification(ready, overdueGarment)).isNull();
        assertThat(notification(ready, "GARMENT_READY:" + garmentId + ":")).isNotNull();
        assertThat(notification(ready, "PAYMENT_PENDING:" + orderId + ":").get("message").asText())
                .startsWith("₹1500.00 due");
        assertThat(notification(designer.get("/api/v1/notifications").body, "PAYMENT_PENDING:")).isNull();
        assertThat(keys(tailor.get("/api/v1/notifications").body)).isEmpty();
        assertThat(owner.get("/api/v1/dashboard/summary").expect(200).body.get("lowStockItems").asLong())
                .isPositive();
    }

    // ------------------------------------------------------------------ Phase 1 completion

    private static final byte[] PNG = {(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A};
    private static final byte[] PDF = "%PDF-1.7".getBytes();

    private static MockMultipartFile file(String name, byte[] content) {
        return new MockMultipartFile("file", name, "application/octet-stream", content);
    }

    @Test
    void customerFilesAndMeasurementImagesAreValidatedAndScopedByPermission() throws Exception {
        Client owner = owner();
        Client designer = staff(owner, "DESIGNER");
        Client tailor = staff(owner, "TAILOR");
        long customerId = createCustomer(owner, "9855511122");
        long profileId = owner.post("/api/v1/customers/" + customerId + "/measurement-profiles",
                Map.of("garmentTypeId", garmentType(owner, "BLOUSE"), "label", "Images"))
                .expect(201).body.get("id").asLong();
        String files = "/api/v1/customers/" + customerId + "/attachments";
        String images = "/api/v1/measurement-profiles/" + profileId + "/images";

        owner.upload(files, file("page.png", "<html>".getBytes()), Map.of()).expect(422);
        assertThat(owner.code()).isEqualTo("UNSUPPORTED_FILE_TYPE");
        long fileId = owner.upload(files, file("id-proof.pdf", PDF), Map.of("caption", "ID proof"))
                .expect(201).body.get("id").asLong();
        owner.upload(images, file("measure.pdf", PDF), Map.of()).expect(422);
        long imageId = designer.upload(images, file("posture.png", PNG), Map.of("caption", "Posture"))
                .expect(201).body.get("id").asLong();

        assertThat(owner.get(files).expect(200).body.findValuesAsText("fileName")).containsExactly("id-proof.pdf");
        assertThat(owner.get(images).expect(200).body.findValuesAsText("fileName")).containsExactly("posture.png");
        MockHttpServletResponse image = owner.raw(images + "/" + imageId + "/content");
        assertThat(image.getContentAsByteArray()).isEqualTo(PNG);
        assertThat(image.getHeader("Content-Disposition")).startsWith("inline");
        assertThat(owner.raw(files + "/" + fileId + "/content").getHeader("Content-Disposition"))
                .startsWith("attachment");
        // A measurement image can't be reached or removed through the customer's files, and vice versa.
        owner.get(files + "/" + imageId + "/content").expect(404);
        owner.delete(files + "/" + imageId).expect(404);
        owner.delete(images + "/" + fileId).expect(404);

        designer.get(files).expect(200);
        designer.upload(files, file("a.png", PNG), Map.of()).expect(403);
        designer.delete(files + "/" + fileId).expect(403);
        tailor.get(files).expect(403);
        tailor.get(images).expect(403);

        designer.delete(images + "/" + imageId).expect(204);
        assertThat(owner.get(images).body).isEmpty();
        assertThat(owner.get("/api/v1/customers/" + customerId + "/activity").body.findValuesAsText("action"))
                .contains("CUSTOMER_ATTACHMENT_ADDED", "MEASUREMENT_IMAGE_ADDED", "MEASUREMENT_IMAGE_REMOVED");

        JsonNode profile = owner.get("/api/v1/measurement-profiles/" + profileId).body.get("profile");
        owner.put("/api/v1/measurement-profiles/" + profileId, Map.of("label", "Images", "active", false,
                "rowVersion", profile.get("rowVersion").asLong())).expect(200);
        owner.upload(images, file("b.png", PNG), Map.of()).expect(422);
        assertThat(owner.code()).isEqualTo("PROFILE_INACTIVE");
        JsonNode customer = owner.get("/api/v1/customers/" + customerId).body;
        owner.post("/api/v1/customers/" + customerId + "/deactivate",
                Map.of("rowVersion", customer.get("rowVersion").asLong())).expect(200);
        owner.upload(files, file("c.png", PNG), Map.of()).expect(422);
        assertThat(owner.code()).isEqualTo("CUSTOMER_INACTIVE");
        assertThat(owner.raw(files + "/" + fileId + "/content").getStatus()).isEqualTo(200);
    }

    @Test
    void customerPaymentsAndDesignPreferencesComeFromOrderHistory() throws Exception {
        Client owner = owner();
        Client designer = staff(owner, "DESIGNER");
        Client tailor = staff(owner, "TAILOR");
        long customerId = createCustomer(owner, "9866611122");
        long kurti = garmentType(owner, "KURTI");
        Map<String, Object> red = Map.of("garmentTypeId", kurti, "quantity", 1, "unitPrice", 1000,
                "measurementsNotRequired", true, "design", Map.of("colour", "Red", "fabric", "Silk"));
        Map<String, Object> lowerRed = Map.of("garmentTypeId", kurti, "quantity", 1, "unitPrice", 500,
                "measurementsNotRequired", true, "design", Map.of("colour", "red"));
        Map<String, Object> blue = Map.of("garmentTypeId", kurti, "quantity", 1, "unitPrice", 300,
                "measurementsNotRequired", true, "design", Map.of("colour", "Blue"));
        owner.post("/api/v1/orders", Map.of("customerId", customerId, "channel", "WALK_IN", "promisedDate", day(5),
                "confirm", true, "items", List.of(red, lowerRed, blue),
                "advancePayment", Map.of("amount", 400, "method", "UPI"))).expect(201);
        JsonNode cancelled = owner.post("/api/v1/orders", Map.of("customerId", customerId, "channel", "WALK_IN",
                "promisedDate", day(5), "confirm", true, "items", List.of(blue),
                "advancePayment", Map.of("amount", 100, "method", "CASH"))).expect(201).body;
        owner.post("/api/v1/orders/" + cancelled.get("id").asLong() + "/cancel",
                Map.of("reason", "Changed plans", "rowVersion", cancelled.get("rowVersion").asLong())).expect(200);
        owner.post("/api/v1/orders", Map.of("customerId", customerId, "channel", "WALK_IN",
                "items", List.of(Map.of("garmentTypeId", kurti, "quantity", 1,
                        "design", Map.of("colour", "Green"))))).expect(201);

        JsonNode payments = designer.get("/api/v1/customers/" + customerId + "/payments?size=1").expect(200).body;
        assertThat(payments.get("billedAmount").decimalValue()).isEqualByComparingTo("1800");
        assertThat(payments.get("paidAmount").decimalValue()).isEqualByComparingTo("500");
        assertThat(payments.get("balanceDue").decimalValue()).isEqualByComparingTo("1400");
        assertThat(payments.at("/payments/totalItems").asInt()).isEqualTo(2);
        assertThat(payments.at("/payments/items")).hasSize(1);
        assertThat(payments.at("/payments/items/0/orderStatus").asText()).isEqualTo("CANCELLED");

        JsonNode design = designer.get("/api/v1/customers/" + customerId + "/design-preferences").expect(200).body;
        assertThat(design.get("designs")).hasSize(3);
        JsonNode colours = design.get("preferences").findParents("attribute").stream()
                .filter(p -> p.get("attribute").asText().equals("colour")).findFirst().orElseThrow().get("values");
        assertThat(colours.findValuesAsText("value")).containsExactly("Red", "Blue");
        assertThat(colours.get(0).get("count").asInt()).isEqualTo(2);

        tailor.get("/api/v1/customers/" + customerId + "/payments").expect(403);
        tailor.get("/api/v1/customers/" + customerId + "/design-preferences").expect(403);
        owner.get("/api/v1/customers/999999999/payments").expect(404);
    }

    private static String resetToken(SimpleMailMessage message) {
        Matcher m = Pattern.compile("https://bms\\.example\\.test/reset-password#token=([A-Za-z0-9_-]+)")
                .matcher(message.getText());
        assertThat(m.find()).as(message.getText()).isTrue();
        return m.group(1);
    }

    private SimpleMailMessage requestReset(Client anonymous, String email, int expectedMails) throws Exception {
        anonymous.post("/api/v1/auth/password-reset/request", Map.of("email", email)).expect(202);
        ArgumentCaptor<SimpleMailMessage> sent = ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(mail, timeout(5000).times(expectedMails)).send(sent.capture());
        return sent.getValue();
    }

    @Test
    void forgottenPasswordsAreResetThroughASingleUseEmailLink() throws Exception {
        Client owner = owner();
        String email = "forgot." + unique() + "@threadsandknots.local";
        long staffId = owner.post("/api/v1/staff", Map.of("email", email, "fullName", "Forgetful Manager",
                "role", "MANAGER", "temporaryPassword", "Temporary-Pass-91")).expect(201).body.get("id").asLong();
        Client session = new Client().login(email, "Temporary-Pass-91");
        Client anonymous = new Client();
        anonymous.get("/api/v1/auth/csrf").expect(200);
        assertThat(anonymous.get("/api/v1/auth/password-reset").expect(200).body.get("enabled").asBoolean())
                .isTrue();
        anonymous.post("/api/v1/auth/password-reset/request", Map.of("email", "nobody@example.com")).expect(202);
        for (int i = 0; i < 5; i++) {
            anonymous.post("/api/v1/auth/login", Map.of("email", email, "password", "wrong")).expect(401);
        }
        anonymous.post("/api/v1/auth/login", Map.of("email", email, "password", "Temporary-Pass-91")).expect(429);

        SimpleMailMessage message = requestReset(anonymous, email.toUpperCase(), 1);
        assertThat(message.getTo()).containsExactly(email);
        String token = resetToken(message);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM password_reset_tokens WHERE token_hash = ?",
                Long.class, token)).isZero();

        String confirm = "/api/v1/auth/password-reset/confirm";
        anonymous.post(confirm, Map.of("token", token, "newPassword", "short")).expect(400);
        anonymous.post(confirm, Map.of("token", token, "newPassword", "Bobbin-And-Lace-42")).expect(204);
        anonymous.post(confirm, Map.of("token", token, "newPassword", "Another-Pass-42")).expect(422);
        assertThat(anonymous.code()).isEqualTo("INVALID_RESET_TOKEN");
        session.get("/api/v1/auth/me").expect(401);
        // The reset also lifts the lockout and clears the forced change of the temporary password.
        Client signedIn = new Client().login(email, "Bobbin-And-Lace-42");
        assertThat(signedIn.body.get("mustChangePassword").asBoolean()).isFalse();

        // A link stops working once an owner resets the password.
        String stale = resetToken(requestReset(anonymous, email, 2));
        owner.post("/api/v1/staff/" + staffId + "/password-reset", Map.of("temporaryPassword", "Temporary-Pass-92"))
                .expect(204);
        anonymous.post(confirm, Map.of("token", stale, "newPassword", "Bobbin-And-Lace-43")).expect(422);

        // At most three links per account per quarter of an hour.
        requestReset(anonymous, email, 3);
        anonymous.post("/api/v1/auth/password-reset/request", Map.of("email", email)).expect(202);
        verify(mail, after(1500).times(3)).send(any(SimpleMailMessage.class));
    }
}
