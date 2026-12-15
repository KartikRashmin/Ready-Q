package com.canteen.canteen_management;

import com.canteen.canteen_management.entity.Category;
import com.canteen.canteen_management.entity.DailyMenu;
import com.canteen.canteen_management.entity.DailyMenuItem;
import com.canteen.canteen_management.entity.MenuItem;
import com.canteen.canteen_management.entity.User;
import com.canteen.canteen_management.repository.CategoryRepository;
import com.canteen.canteen_management.repository.DailyMenuItemRepository;
import com.canteen.canteen_management.repository.DailyMenuRepository;
import com.canteen.canteen_management.repository.MenuItemRepository;
import com.canteen.canteen_management.repository.OrderRepository;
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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// Assumes a clean canteen_test DB (recreate before run, as Day 1 tests do):
// daily-menu dates and today's published menu are shared mutable state across methods.
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class DailyMenuCartCheckoutIntegrationTest {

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
                .andExpect(jsonPath("$.role").value("ADMIN"))
                .andReturn();
        return json(result).get("token").asText();
    }

    private Category createCategory(String name) {
        return categoryRepository.save(Category.builder().name(name).displayOrder(50).build());
    }

    private MenuItem createMenuItem(Category category, String name, String price) {
        return menuItemRepository.save(MenuItem.builder()
                .category(category).name(name).price(new BigDecimal(price))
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

    // ─── Admin daily menus ────────────────────────────────────────────────────

    @Test
    void adminDailyMenuCrudPublishUnpublish() throws Exception {
        String admin = adminToken();
        LocalDate future = LocalDate.now().plusDays(7);
        MenuItem item = createMenuItem(createCategory(unique("Day2Cat")), unique("Future Item"), "60.00");

        mockMvc.perform(post("/api/admin/daily-menus")
                        .header("Authorization", "Bearer " + admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"menuDate":"%s"}
                                """.formatted(future)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.menuDate").value(future.toString()))
                .andExpect(jsonPath("$.published").value(false));

        // Empty menu cannot be published.
        mockMvc.perform(post("/api/admin/daily-menus/{date}/publish", future)
                        .header("Authorization", "Bearer " + admin))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400));

        mockMvc.perform(post("/api/admin/daily-menus/{date}/items", future)
                        .header("Authorization", "Bearer " + admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"menuItemId":%d,"stockQuantity":5,"available":true}
                                """.formatted(item.getId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].stockQuantity").value(5));

        mockMvc.perform(post("/api/admin/daily-menus/{date}/publish", future)
                        .header("Authorization", "Bearer " + admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.published").value(true))
                .andExpect(jsonPath("$.publishedAt").exists());

        mockMvc.perform(patch("/api/admin/daily-menus/{date}/items/{menuItemId}", future, item.getId())
                        .header("Authorization", "Bearer " + admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"menuItemId":%d,"stockQuantity":3,"available":true}
                                """.formatted(item.getId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].stockQuantity").value(3));

        MvcResult unpublished = mockMvc.perform(post("/api/admin/daily-menus/{date}/unpublish", future)
                        .header("Authorization", "Bearer " + admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.published").value(false))
                .andReturn();
        assertThat(json(unpublished).get("publishedAt").isNull()).isTrue();

        mockMvc.perform(delete("/api/admin/daily-menus/{date}/items/{menuItemId}", future, item.getId())
                        .header("Authorization", "Bearer " + admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(0));
    }

    @Test
    void categoryCrudAndDeleteConflictWhenReferenced() throws Exception {
        String admin = adminToken();
        String name = unique("Day2DelCat");

        MvcResult created = mockMvc.perform(post("/api/admin/categories")
                        .header("Authorization", "Bearer " + admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"%s","displayOrder":42}
                                """.formatted(name)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value(name))
                .andReturn();
        long categoryId = json(created).get("id").asLong();

        createMenuItem(categoryRepository.findById(categoryId).orElseThrow(), unique("Ref Item"), "10.00");

        mockMvc.perform(delete("/api/admin/categories/{id}", categoryId)
                        .header("Authorization", "Bearer " + admin))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.status").value(409));

        mockMvc.perform(put("/api/admin/categories/{id}", categoryId)
                        .header("Authorization", "Bearer " + admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"%s-renamed","displayOrder":43}
                                """.formatted(name)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value(name + "-renamed"));

        // Unreferenced category deletes cleanly.
        MvcResult empty = mockMvc.perform(post("/api/admin/categories")
                        .header("Authorization", "Bearer " + admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"%s-empty","displayOrder":1}
                                """.formatted(name)))
                .andExpect(status().isOk())
                .andReturn();
        long emptyId = json(empty).get("id").asLong();
        mockMvc.perform(delete("/api/admin/categories/{id}", emptyId)
                        .header("Authorization", "Bearer " + admin))
                .andExpect(status().isNoContent());
    }

    @Test
    void todayMenuDraftHiddenThenPublishedVisible() throws Exception {
        String admin = adminToken();
        LocalDate today = LocalDate.now();
        MenuItem item = createMenuItem(createCategory(unique("Day2TodayCat")), unique("Today Item"), "60.00");

        mockMvc.perform(post("/api/admin/daily-menus")
                        .header("Authorization", "Bearer " + admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"menuDate":"%s"}
                                """.formatted(today)))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/admin/daily-menus/{date}/items", today)
                        .header("Authorization", "Bearer " + admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"menuItemId":%d,"stockQuantity":7,"available":true}
                                """.formatted(item.getId())))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/admin/daily-menus/{date}/unpublish", today)
                        .header("Authorization", "Bearer " + admin))
                .andExpect(status().isOk());

        // Draft => structured empty state, no auth required.
        mockMvc.perform(get("/api/menu/today"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.menuDate").value(today.toString()))
                .andExpect(jsonPath("$.published").value(false))
                .andExpect(jsonPath("$.items.length()").value(0));

        mockMvc.perform(post("/api/admin/daily-menus/{date}/publish", today)
                        .header("Authorization", "Bearer " + admin))
                .andExpect(status().isOk());

        MvcResult visible = mockMvc.perform(get("/api/menu/today"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.published").value(true))
                .andReturn();
        JsonNode items = json(visible).get("items");
        JsonNode mine = null;
        for (JsonNode node : items) {
            if (node.get("menuItemId").asLong() == item.getId()) {
                mine = node;
            }
        }
        assertThat(mine).isNotNull();
        assertThat(mine.get("stockQuantity").asInt()).isEqualTo(7);
        assertThat(mine.get("available").asBoolean()).isTrue();
        assertThat(mine.get("price").decimalValue()).isEqualByComparingTo("60.00");
    }

    // ─── DB cart ──────────────────────────────────────────────────────────────

    @Test
    void dbCartAddUpdateRemoveClearAndNegativeQuantityRejected() throws Exception {
        String token = registerAndGetToken(unique("cart") + "@test.local");
        MenuItem item = createMenuItem(createCategory(unique("Day2CartCat")), unique("Cart Item"), "40.00");
        ensureTodayPublished(item, 9);

        MvcResult added = mockMvc.perform(post("/api/student/cart/add")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"menuItemId":%d,"quantity":2}
                                """.formatted(item.getId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.itemCount").value(2))
                .andExpect(jsonPath("$.items[0].quantity").value(2))
                .andExpect(jsonPath("$.items[0].availableToday").value(true))
                .andExpect(jsonPath("$.items[0].stockQuantity").value(9))
                .andReturn();
        assertThat(json(added).get("totalAmount").decimalValue()).isEqualByComparingTo("80.00");

        mockMvc.perform(post("/api/student/cart/add")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"menuItemId":%d,"quantity":-1}
                                """.formatted(item.getId())))
                .andExpect(status().isBadRequest());

        mockMvc.perform(put("/api/student/cart/update/{menuItemId}", item.getId())
                        .header("Authorization", "Bearer " + token)
                        .param("quantity", "3"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.itemCount").value(3));

        mockMvc.perform(put("/api/student/cart/update/{menuItemId}", item.getId())
                        .header("Authorization", "Bearer " + token)
                        .param("quantity", "0"))
                .andExpect(status().isBadRequest());

        mockMvc.perform(delete("/api/student/cart/items/{menuItemId}", item.getId())
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.itemCount").value(0))
                .andExpect(jsonPath("$.items.length()").value(0));

        mockMvc.perform(post("/api/student/cart/add")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"menuItemId":%d,"quantity":1}
                                """.formatted(item.getId())))
                .andExpect(status().isOk());
        mockMvc.perform(delete("/api/student/cart/clear")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isNoContent());
        mockMvc.perform(get("/api/student/cart")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.itemCount").value(0));
    }

    // ─── Checkout ─────────────────────────────────────────────────────────────

    @Test
    void checkoutHappyPathDecrementsStockSnapshotsAndClearsCart() throws Exception {
        String email = unique("checkout") + "@test.local";
        String token = registerAndGetToken(email);
        String itemName = unique("Checkout Item");
        MenuItem item = createMenuItem(createCategory(unique("Day2CheckoutCat")), itemName, "75.00");
        DailyMenu menu = ensureTodayPublished(item, 10);

        mockMvc.perform(post("/api/student/cart/add")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"menuItemId":%d,"quantity":2}
                                """.formatted(item.getId())))
                .andExpect(status().isOk());

        MvcResult placed = mockMvc.perform(post("/api/student/orders/place")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"paymentMethod":"CASH","notes":"happy path"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PLACED"))
                .andExpect(jsonPath("$.paymentStatus").value("UNPAID"))
                .andExpect(jsonPath("$.dailyMenuId").value(menu.getId()))
                .andReturn();

        JsonNode order = json(placed);
        assertThat(order.get("totalPrice").decimalValue()).isEqualByComparingTo("150.00");
        long orderId = order.get("id").asLong();

        assertThat(stockOf(menu, item.getId())).isEqualTo(8);

        mockMvc.perform(get("/api/student/cart")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.itemCount").value(0));

        var saved = orderRepository.findWithItemsById(orderId).orElseThrow();
        assertThat(saved.getOrderItems()).hasSize(1);
        assertThat(saved.getOrderItems().get(0).getItemName()).isEqualTo(itemName);
        assertThat(saved.getOrderItems().get(0).getUnitPrice()).isEqualByComparingTo("75.00");
        assertThat(saved.getOrderItems().get(0).getQuantity()).isEqualTo(2);
    }

    @Test
    void checkoutRollsBackAtomicallyOnInsufficientStock() throws Exception {
        String email = unique("rollback") + "@test.local";
        String token = registerAndGetToken(email);
        Category category = createCategory(unique("Day2RollbackCat"));
        MenuItem itemA = createMenuItem(category, unique("Rollback A"), "10.00");
        MenuItem itemB = createMenuItem(category, unique("Rollback B"), "20.00");
        DailyMenu menu = ensureTodayPublished(itemA, 5);
        ensureTodayPublished(itemB, 1);

        mockMvc.perform(post("/api/student/cart/add")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"menuItemId":%d,"quantity":1}
                                """.formatted(itemA.getId())))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/student/cart/add")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"menuItemId":%d,"quantity":2}
                                """.formatted(itemB.getId())))
                .andExpect(status().isOk());

        // B requests 2 but only 1 in stock: whole checkout must roll back.
        mockMvc.perform(post("/api/student/orders/place")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"paymentMethod":"UPI"}
                                """))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.status").value(409));

        assertThat(stockOf(menu, itemA.getId())).isEqualTo(5);
        assertThat(stockOf(menu, itemB.getId())).isEqualTo(1);

        // Cart untouched, and no order was persisted for this user.
        mockMvc.perform(get("/api/student/cart")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.itemCount").value(3));
        Long userId = userRepository.findByEmail(email).orElseThrow().getId();
        assertThat(orderRepository.findByUserId(userId)).isEmpty();
    }
}
