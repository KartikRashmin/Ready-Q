package com.canteen.canteen_management;

import com.canteen.canteen_management.entity.Category;
import com.canteen.canteen_management.entity.DailyMenu;
import com.canteen.canteen_management.entity.DailyMenuItem;
import com.canteen.canteen_management.entity.MenuItem;
import com.canteen.canteen_management.repository.CategoryRepository;
import com.canteen.canteen_management.repository.DailyMenuItemRepository;
import com.canteen.canteen_management.repository.DailyMenuRepository;
import com.canteen.canteen_management.repository.MenuItemRepository;
import com.canteen.canteen_management.repository.OrderRepository;
import com.canteen.canteen_management.repository.UserRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.ActiveProfiles;

import java.math.BigDecimal;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;

// Real-thread race against a real HTTP server (RANDOM_PORT) using the JDK HttpClient:
// two students simultaneously check out the last 1 unit -> exactly one 200, one 409, stock 0.
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
class DailyMenuConcurrencyIntegrationTest {

    @LocalServerPort
    private int port;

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
    private UserRepository userRepository;

    private final ObjectMapper objectMapper = new ObjectMapper();
    private final HttpClient http = HttpClient.newHttpClient();

    private String unique(String prefix) {
        return prefix + "-" + UUID.randomUUID().toString().substring(0, 8);
    }

    private HttpResponse<String> postJson(String path, String token, String body) throws Exception {
        HttpRequest.Builder builder = HttpRequest.newBuilder()
                .uri(URI.create("http://localhost:" + port + path))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(body));
        if (token != null) {
            builder.header("Authorization", "Bearer " + token);
        }
        return http.send(builder.build(), HttpResponse.BodyHandlers.ofString());
    }

    private record Student(String email, String token) {
    }

    private Student registerStudent() throws Exception {
        String email = unique("race") + "@test.local";
        HttpResponse<String> response = postJson("/api/auth/register", null, """
                {"name":"Race User","email":"%s","password":"Password@123","phone":"9999999999"}
                """.formatted(email));
        assertThat(response.statusCode()).isEqualTo(200);
        return new Student(email, objectMapper.readTree(response.body()).get("token").asText());
    }

    @Test
    void twoThreadsBuyingLastUnitExactlyOneSucceeds() throws Exception {
        Category category = categoryRepository.save(Category.builder()
                .name(unique("Day2RaceCat")).displayOrder(70).build());
        MenuItem item = menuItemRepository.save(MenuItem.builder()
                .category(category).name(unique("Race Item")).price(new BigDecimal("30.00"))
                .available(true).veg(true).build());

        DailyMenu menu = dailyMenuRepository.findByMenuDate(LocalDate.now())
                .orElseGet(() -> dailyMenuRepository.save(DailyMenu.builder()
                        .menuDate(LocalDate.now()).status(DailyMenu.Status.PUBLISHED)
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
                        .dailyMenu(menuRef).menuItem(item).stockQuantity(1).available(true).build());
        dailyItem.setStockQuantity(1);
        dailyItem.setAvailable(true);
        dailyMenuItemRepository.save(dailyItem);

        Student first = registerStudent();
        Student second = registerStudent();
        for (Student student : List.of(first, second)) {
            HttpResponse<String> added = postJson("/api/student/cart/add", student.token(), """
                    {"menuItemId":%d,"quantity":1}
                    """.formatted(item.getId()));
            assertThat(added.statusCode()).isEqualTo(200);
        }

        ExecutorService executor = Executors.newFixedThreadPool(2);
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        List<Future<Integer>> futures = new ArrayList<>();
        for (Student student : List.of(first, second)) {
            futures.add(executor.submit(() -> {
                ready.countDown();
                start.await(10, TimeUnit.SECONDS);
                HttpResponse<String> placed = postJson("/api/student/orders/place", student.token(), """
                        {"paymentMethod":"CASH"}
                        """);
                return placed.statusCode();
            }));
        }
        assertThat(ready.await(10, TimeUnit.SECONDS)).isTrue();
        start.countDown();

        List<Integer> statuses = new ArrayList<>();
        for (Future<Integer> future : futures) {
            statuses.add(future.get(60, TimeUnit.SECONDS));
        }
        executor.shutdownNow();
        Collections.sort(statuses);

        assertThat(statuses).containsExactly(200, 409);
        int finalStock = dailyMenuItemRepository
                .findByDailyMenuIdAndMenuItemId(menu.getId(), item.getId())
                .orElseThrow().getStockQuantity();
        assertThat(finalStock).isEqualTo(0);
    }

    // H1: same student double-submits checkout. The carts-row FOR UPDATE lock must serialize
    // the two requests: one 200, one 400 (cart already claimed/cleared), stock decremented once.
    @Test
    void sameUserDoubleCheckoutExactlyOneSucceeds() throws Exception {
        Category category = categoryRepository.save(Category.builder()
                .name(unique("Day2SameUserCat")).displayOrder(71).build());
        MenuItem item = menuItemRepository.save(MenuItem.builder()
                .category(category).name(unique("SameUser Item")).price(new BigDecimal("45.00"))
                .available(true).veg(true).build());

        DailyMenu menu = dailyMenuRepository.findByMenuDate(LocalDate.now())
                .orElseGet(() -> dailyMenuRepository.save(DailyMenu.builder()
                        .menuDate(LocalDate.now()).status(DailyMenu.Status.PUBLISHED)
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
                        .dailyMenu(menuRef).menuItem(item).stockQuantity(5).available(true).build());
        dailyItem.setStockQuantity(5);
        dailyItem.setAvailable(true);
        dailyMenuItemRepository.save(dailyItem);

        Student student = registerStudent();
        HttpResponse<String> added = postJson("/api/student/cart/add", student.token(), """
                {"menuItemId":%d,"quantity":1}
                """.formatted(item.getId()));
        assertThat(added.statusCode()).isEqualTo(200);

        ExecutorService executor = Executors.newFixedThreadPool(2);
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        List<Future<Integer>> futures = new ArrayList<>();
        for (int i = 0; i < 2; i++) {
            futures.add(executor.submit(() -> {
                ready.countDown();
                start.await(10, TimeUnit.SECONDS);
                HttpResponse<String> placed = postJson("/api/student/orders/place", student.token(), """
                        {"paymentMethod":"CASH"}
                        """);
                return placed.statusCode();
            }));
        }
        assertThat(ready.await(10, TimeUnit.SECONDS)).isTrue();
        start.countDown();

        List<Integer> statuses = new ArrayList<>();
        for (Future<Integer> future : futures) {
            statuses.add(future.get(60, TimeUnit.SECONDS));
        }
        executor.shutdownNow();
        Collections.sort(statuses);

        // Winner 200; loser blocks on the cart lock, then sees the cleared cart -> 400.
        assertThat(statuses).containsExactly(200, 400);

        int finalStock = dailyMenuItemRepository
                .findByDailyMenuIdAndMenuItemId(menu.getId(), item.getId())
                .orElseThrow().getStockQuantity();
        assertThat(finalStock).isEqualTo(4);

        Long userId = userRepository.findByEmail(student.email()).orElseThrow().getId();
        assertThat(orderRepository.findByUserId(userId)).hasSize(1);
    }
}
