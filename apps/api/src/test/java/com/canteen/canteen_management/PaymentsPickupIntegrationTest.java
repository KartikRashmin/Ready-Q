package com.canteen.canteen_management;

import com.canteen.canteen_management.entity.Category;
import com.canteen.canteen_management.entity.DailyMenu;
import com.canteen.canteen_management.entity.DailyMenuItem;
import com.canteen.canteen_management.entity.MenuItem;
import com.canteen.canteen_management.entity.Order;
import com.canteen.canteen_management.entity.Payment;
import com.canteen.canteen_management.entity.PickupToken;
import com.canteen.canteen_management.entity.User;
import com.canteen.canteen_management.repository.CategoryRepository;
import com.canteen.canteen_management.repository.DailyMenuItemRepository;
import com.canteen.canteen_management.repository.DailyMenuRepository;
import com.canteen.canteen_management.repository.MenuItemRepository;
import com.canteen.canteen_management.repository.OrderRepository;
import com.canteen.canteen_management.repository.PaymentRepository;
import com.canteen.canteen_management.repository.PickupTokenRepository;
import com.canteen.canteen_management.repository.UserRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// Full Day 3 suite: payments + pickup lifecycle. Assumes clean canteen_test (as other suites).
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class PaymentsPickupIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    private final ObjectMapper objectMapper = new ObjectMapper();

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private CategoryRepository categoryRepository;

    @Autowired
    private MenuItemRepository menuItemRepository;

    @Autowired
    private DailyMenuRepository dailyMenuRepository;

    @Autowired
    private DailyMenuItemRepository dailyMenuItemRepository;

    @Autowired
    private OrderRepository orderRepository;

    @Autowired
    private PaymentRepository paymentRepository;

    @Autowired
    private PickupTokenRepository pickupTokenRepository;

    private String unique(String prefix) {
        return prefix + "-" + UUID.randomUUID().toString().substring(0, 8);
    }

    private JsonNode json(MvcResult result) throws Exception {
        return objectMapper.readTree(result.getResponse().getContentAsString());
    }

    private String registerAndGetToken(String email) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Test User","email":"%s","password":"Password@123","phone":"9999999999"}
                                """.formatted(email)))
                .andExpect(status().isOk())
                .andReturn();
        return json(result).get("token").asText();
    }

    private String adminToken() throws Exception {
        String email = unique("admin") + "@test.local";
        userRepository.save(User.builder()
                .name("Test Admin").email(email)
                .password(passwordEncoder.encode("Password@123"))
                .phone("9999999999").role(User.Role.ADMIN).active(true).build());
        MvcResult result = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"%s","password":"Password@123"}
                                """.formatted(email)))
                .andExpect(status().isOk())
                .andReturn();
        return json(result).get("token").asText();
    }

    private MenuItem createMenuItem(String price) {
        Category category = categoryRepository.save(Category.builder()
                .name(unique("Day3Cat")).displayOrder(80).build());
        return menuItemRepository.save(MenuItem.builder()
                .category(category).name(unique("Day3 Item")).price(new BigDecimal(price))
                .available(true).veg(true).build());
    }

    private DailyMenu ensureTodayPublished(MenuItem item, int stock) {
        LocalDate today = LocalDate.now();
        DailyMenu menu = dailyMenuRepository.findByMenuDate(today)
                .orElseGet(() -> dailyMenuRepository.save(DailyMenu.builder()
                        .menuDate(today).status(DailyMenu.Status.PUBLISHED)
                        .publishedAt(LocalDateTime.now()).build()));
        if (menu.getStatus() != DailyMenu.Status.PUBLISHED) {
            menu.setStatus(DailyMenu.Status.PUBLISHED);
            menu.setPublishedAt(LocalDateTime.now());
            menu = dailyMenuRepository.save(menu);
        }
        final DailyMenu menuRef = menu;
        DailyMenuItem dailyItem = dailyMenuItemRepository
                .findByDailyMenuIdAndMenuItemId(menu.getId(), item.getId())
                .orElseGet(() -> DailyMenuItem.builder()
                        .dailyMenu(menuRef).menuItem(item).stockQuantity(stock).available(true).build());
        dailyItem.setStockQuantity(stock);
        dailyItem.setAvailable(true);
        dailyMenuItemRepository.save(dailyItem);
        return menu;
    }

    private int stockOf(DailyMenu menu, Long menuItemId) {
        return dailyMenuItemRepository.findByDailyMenuIdAndMenuItemId(menu.getId(), menuItemId)
                .orElseThrow().getStockQuantity();
    }

    private record PlacedOrder(long id, String pickupToken) {
    }

    private PlacedOrder placeOrder(String studentToken, MenuItem item, int quantity) throws Exception {
        mockMvc.perform(post("/api/student/cart/add")
                        .header("Authorization", "Bearer " + studentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"menuItemId":%d,"quantity":%d}
                                """.formatted(item.getId(), quantity)))
                .andExpect(status().isOk());
        MvcResult placed = mockMvc.perform(post("/api/student/orders/place")
                        .header("Authorization", "Bearer " + studentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"paymentMethod":"UPI"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.pickupToken").exists())
                .andReturn();
        JsonNode order = json(placed);
        return new PlacedOrder(order.get("id").asLong(), order.get("pickupToken").asText());
    }

    private void adminPatchStatus(String adminToken, long orderId, String pathSuffix) throws Exception {
        mockMvc.perform(patch("/api/admin/orders/{id}" + pathSuffix, orderId)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());
    }

    @Test
    void fullLifecyclePlacePayPrepareReadyVerifyCollected() throws Exception {
        String student = registerAndGetToken(unique("lc") + "@test.local");
        String admin = adminToken();
        MenuItem item = createMenuItem("55.00");
        ensureTodayPublished(item, 10);

        PlacedOrder placed = placeOrder(student, item, 1);
        assertThat(placed.pickupToken()).matches("RQ-[A-Z2-9]{6}");

        // Server-side unpaid payment row was created with the placement.
        Payment payment = paymentRepository.findByOrderId(placed.id()).orElseThrow();
        assertThat(payment.getStatus()).isEqualTo(Order.PaymentStatus.UNPAID);
        assertThat(payment.getAmount()).isEqualByComparingTo("55.00");
        assertThat(payment.getMode()).isNull();

        mockMvc.perform(post("/api/student/orders/{id}/pay-simulated", placed.id())
                        .header("Authorization", "Bearer " + student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.paymentStatus").value("PAID"));

        payment = paymentRepository.findByOrderId(placed.id()).orElseThrow();
        assertThat(payment.getStatus()).isEqualTo(Order.PaymentStatus.PAID);
        assertThat(payment.getMode()).isEqualTo(Payment.Mode.SIMULATED);
        assertThat(payment.getPaidAt()).isNotNull();

        adminPatchStatus(admin, placed.id(), "/status?status=ACCEPTED");
        adminPatchStatus(admin, placed.id(), "/prepare");
        adminPatchStatus(admin, placed.id(), "/ready");

        // Lowercase manual entry must work (normalization), and duplicates must 409.
        mockMvc.perform(post("/api/admin/pickup/verify")
                        .header("Authorization", "Bearer " + admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"token":"%s"}
                                """.formatted(placed.pickupToken().toLowerCase())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.orderId").value(placed.id()))
                .andExpect(jsonPath("$.status").value("COLLECTED"))
                .andExpect(jsonPath("$.paymentStatus").value("PAID"));

        PickupToken token = pickupTokenRepository.findByOrderId(placed.id()).orElseThrow();
        assertThat(token.getStatus()).isEqualTo(PickupToken.Status.USED);
        assertThat(token.getUsedAt()).isNotNull();
        assertThat(orderRepository.findById(placed.id()).orElseThrow().getStatus())
                .isEqualTo(Order.OrderStatus.COLLECTED);

        mockMvc.perform(post("/api/admin/pickup/verify")
                        .header("Authorization", "Bearer " + admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"token":"%s"}
                                """.formatted(placed.pickupToken())))
                .andExpect(status().isConflict());
    }

    @Test
    void unpaidPickupAttemptRejected() throws Exception {
        String student = registerAndGetToken(unique("unpaid") + "@test.local");
        String admin = adminToken();
        MenuItem item = createMenuItem("20.00");
        ensureTodayPublished(item, 5);
        PlacedOrder placed = placeOrder(student, item, 1);

        adminPatchStatus(admin, placed.id(), "/status?status=ACCEPTED");
        adminPatchStatus(admin, placed.id(), "/prepare");
        adminPatchStatus(admin, placed.id(), "/ready");

        mockMvc.perform(post("/api/admin/pickup/verify")
                        .header("Authorization", "Bearer " + admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"token":"%s"}
                                """.formatted(placed.pickupToken())))
                .andExpect(status().isConflict());

        // Generic /complete back door must also enforce PAID (safeguard 1).
        mockMvc.perform(patch("/api/admin/orders/{id}/complete", placed.id())
                        .header("Authorization", "Bearer " + admin))
                .andExpect(status().isConflict());

        assertThat(pickupTokenRepository.findByOrderId(placed.id()).orElseThrow().getStatus())
                .isEqualTo(PickupToken.Status.ACTIVE);
        assertThat(orderRepository.findById(placed.id()).orElseThrow().getStatus())
                .isEqualTo(Order.OrderStatus.READY);
    }

    @Test
    void payAtCounterThenDoublePayConflicts() throws Exception {
        String student = registerAndGetToken(unique("counter") + "@test.local");
        String admin = adminToken();
        MenuItem item = createMenuItem("35.00");
        ensureTodayPublished(item, 5);
        PlacedOrder placed = placeOrder(student, item, 1);

        mockMvc.perform(post("/api/admin/orders/{id}/confirm-payment", placed.id())
                        .header("Authorization", "Bearer " + admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.paymentStatus").value("PAID"));

        Payment payment = paymentRepository.findByOrderId(placed.id()).orElseThrow();
        assertThat(payment.getMode()).isEqualTo(Payment.Mode.PAY_AT_COUNTER);
        assertThat(payment.getPaidAt()).isNotNull();

        mockMvc.perform(post("/api/student/orders/{id}/pay-simulated", placed.id())
                        .header("Authorization", "Bearer " + student))
                .andExpect(status().isConflict());
        mockMvc.perform(post("/api/admin/orders/{id}/confirm-payment", placed.id())
                        .header("Authorization", "Bearer " + admin))
                .andExpect(status().isConflict());
    }

    @Test
    void cancelRestoresStockAndRefundsWhenPaid() throws Exception {
        String student = registerAndGetToken(unique("cancel") + "@test.local");
        MenuItem item = createMenuItem("25.00");
        DailyMenu menu = ensureTodayPublished(item, 10);
        PlacedOrder placed = placeOrder(student, item, 2);
        assertThat(stockOf(menu, item.getId())).isEqualTo(8);

        mockMvc.perform(post("/api/student/orders/{id}/pay-simulated", placed.id())
                        .header("Authorization", "Bearer " + student))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/student/orders/{id}/cancel", placed.id())
                        .header("Authorization", "Bearer " + student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELLED"))
                .andExpect(jsonPath("$.paymentStatus").value("REFUNDED"));

        assertThat(stockOf(menu, item.getId())).isEqualTo(10);
        assertThat(paymentRepository.findByOrderId(placed.id()).orElseThrow().getStatus())
                .isEqualTo(Order.PaymentStatus.REFUNDED);
        assertThat(pickupTokenRepository.findByOrderId(placed.id()).orElseThrow().getStatus())
                .isEqualTo(PickupToken.Status.CANCELLED);
    }

    @Test
    void cancelBlockedOncePreparingAndGenericStatusHasNoBackDoor() throws Exception {
        String student = registerAndGetToken(unique("blocked") + "@test.local");
        String admin = adminToken();
        MenuItem item = createMenuItem("15.00");
        DailyMenu menu = ensureTodayPublished(item, 5);
        PlacedOrder placed = placeOrder(student, item, 1);
        assertThat(stockOf(menu, item.getId())).isEqualTo(4);

        adminPatchStatus(admin, placed.id(), "/status?status=ACCEPTED");
        adminPatchStatus(admin, placed.id(), "/prepare");

        mockMvc.perform(post("/api/student/orders/{id}/cancel", placed.id())
                        .header("Authorization", "Bearer " + student))
                .andExpect(status().isConflict());
        mockMvc.perform(post("/api/admin/orders/{id}/cancel", placed.id())
                        .header("Authorization", "Bearer " + admin))
                .andExpect(status().isConflict());
        // Generic status path still cannot skip the lifecycle (guard) ...
        mockMvc.perform(patch("/api/admin/orders/{id}/status?status=CANCELLED", placed.id())
                        .header("Authorization", "Bearer " + admin))
                .andExpect(status().isBadRequest());

        assertThat(stockOf(menu, item.getId())).isEqualTo(4);
        assertThat(orderRepository.findById(placed.id()).orElseThrow().getStatus())
                .isEqualTo(Order.OrderStatus.PREPARING);
        assertThat(pickupTokenRepository.findByOrderId(placed.id()).orElseThrow().getStatus())
                .isEqualTo(PickupToken.Status.ACTIVE);
    }

    @Test
    void genericStatusCancelRestocksToo() throws Exception {
        String student = registerAndGetToken(unique("generic-cancel") + "@test.local");
        String admin = adminToken();
        MenuItem item = createMenuItem("18.00");
        DailyMenu menu = ensureTodayPublished(item, 6);
        PlacedOrder placed = placeOrder(student, item, 1);
        assertThat(stockOf(menu, item.getId())).isEqualTo(5);

        mockMvc.perform(patch("/api/admin/orders/{id}/status?status=CANCELLED", placed.id())
                        .header("Authorization", "Bearer " + admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELLED"));

        assertThat(stockOf(menu, item.getId())).isEqualTo(6);
        assertThat(pickupTokenRepository.findByOrderId(placed.id()).orElseThrow().getStatus())
                .isEqualTo(PickupToken.Status.CANCELLED);
    }

    @Test
    void roleAndOwnershipChecksOnPaymentAndPickupEndpoints() throws Exception {
        String owner = registerAndGetToken(unique("owner3") + "@test.local");
        String other = registerAndGetToken(unique("other3") + "@test.local");
        String admin = adminToken();
        MenuItem item = createMenuItem("12.00");
        ensureTodayPublished(item, 5);
        PlacedOrder placed = placeOrder(owner, item, 1);

        // Foreign student: 404 (existence not leaked), same as order reads.
        mockMvc.perform(post("/api/student/orders/{id}/pay-simulated", placed.id())
                        .header("Authorization", "Bearer " + other))
                .andExpect(status().isNotFound());
        mockMvc.perform(post("/api/student/orders/{id}/cancel", placed.id())
                        .header("Authorization", "Bearer " + other))
                .andExpect(status().isNotFound());

        // Student on admin-only endpoints: 403. Anonymous: 401.
        mockMvc.perform(post("/api/admin/orders/{id}/confirm-payment", placed.id())
                        .header("Authorization", "Bearer " + owner))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/admin/pickup/verify")
                        .header("Authorization", "Bearer " + owner)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"token":"%s"}
                                """.formatted(placed.pickupToken())))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/admin/summary/today")
                        .header("Authorization", "Bearer " + owner))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/admin/summary/today"))
                .andExpect(status().isUnauthorized());
        assertThat(admin).isNotBlank();
    }

    @Test
    void adminDailySummaryCountsTodayOrdersAndPaidSales() throws Exception {
        String admin = adminToken();
        String student = registerAndGetToken(unique("summary") + "@test.local");
        MenuItem item = createMenuItem("44.00");
        ensureTodayPublished(item, 20);

        MvcResult before = mockMvc.perform(get("/api/admin/summary/today")
                        .header("Authorization", "Bearer " + admin))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode beforeJson = json(before);
        long ordersBefore = beforeJson.get("totalOrders").asLong();
        BigDecimal paidBefore = beforeJson.get("totalPaidSales").decimalValue();
        long placedBefore = beforeJson.get("countsByStatus").get("PLACED").asLong();

        PlacedOrder placed = placeOrder(student, item, 1);
        mockMvc.perform(post("/api/student/orders/{id}/pay-simulated", placed.id())
                        .header("Authorization", "Bearer " + student))
                .andExpect(status().isOk());

        MvcResult after = mockMvc.perform(get("/api/admin/summary/today")
                        .header("Authorization", "Bearer " + admin))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode afterJson = json(after);
        assertThat(afterJson.get("totalOrders").asLong()).isEqualTo(ordersBefore + 1);
        assertThat(afterJson.get("countsByStatus").get("PLACED").asLong()).isEqualTo(placedBefore + 1);
        assertThat(afterJson.get("totalPaidSales").decimalValue())
                .isEqualByComparingTo(paidBefore.add(new BigDecimal("44.00")));
    }
}
