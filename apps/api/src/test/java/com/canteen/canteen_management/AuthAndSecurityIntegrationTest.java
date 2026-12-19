package com.canteen.canteen_management;

import com.canteen.canteen_management.entity.Category;
import com.canteen.canteen_management.entity.DailyMenu;
import com.canteen.canteen_management.entity.DailyMenuItem;
import com.canteen.canteen_management.entity.MenuItem;
import com.canteen.canteen_management.repository.CategoryRepository;
import com.canteen.canteen_management.repository.DailyMenuItemRepository;
import com.canteen.canteen_management.repository.DailyMenuRepository;
import com.canteen.canteen_management.repository.MenuItemRepository;
import com.canteen.canteen_management.repository.UserRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import javax.crypto.SecretKey;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.Date;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AuthAndSecurityIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    // Boot 4 registers a Jackson 3 (tools.jackson) ObjectMapper bean, so parse
    // responses with a locally instantiated mapper instead of autowiring one.
    private final ObjectMapper objectMapper = new ObjectMapper();

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private CategoryRepository categoryRepository;

    @Autowired
    private MenuItemRepository menuItemRepository;

    @Autowired
    private DailyMenuRepository dailyMenuRepository;

    @Autowired
    private DailyMenuItemRepository dailyMenuItemRepository;

    @Value("${jwt.secret}")
    private String jwtSecret;

    private String mintToken(String email, String signingSecret, long issuedAtMs, long expirationMs) {
        SecretKey key = Keys.hmacShaKeyFor(signingSecret.getBytes(StandardCharsets.UTF_8));
        return Jwts.builder()
                .subject(email)
                .issuedAt(new Date(issuedAtMs))
                .expiration(new Date(expirationMs))
                .signWith(key)
                .compact();
    }

    private String mintTokenWithoutExpiration(String email, String signingSecret, long issuedAtMs) {
        SecretKey key = Keys.hmacShaKeyFor(signingSecret.getBytes(StandardCharsets.UTF_8));
        return Jwts.builder()
                .subject(email)
                .issuedAt(new Date(issuedAtMs))
                .signWith(key)
                .compact();
    }

    private String uniqueEmail(String prefix) {
        return prefix + "-" + UUID.randomUUID().toString().substring(0, 8) + "@test.local";
    }

    private String registerAndGetToken(String email, String password) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Test User","email":"%s","password":"%s","phone":"9999999999"}
                                """.formatted(email, password)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.role").value("STUDENT"))
                .andReturn();
        JsonNode body = objectMapper.readTree(result.getResponse().getContentAsString());
        String token = body.get("token").asText();
        assertThat(token).isNotBlank();
        return token;
    }

    @Test
    void registerWithInvalidPayloadReturns400WithFieldErrors() throws Exception {
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"","email":"not-an-email","password":"short","phone":"9999999999"}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.fieldErrors.name").exists())
                .andExpect(jsonPath("$.fieldErrors.email").exists())
                .andExpect(jsonPath("$.fieldErrors.password").exists());
    }

    @Test
    void studentRegisterAndLoginReturnsValidJwtWithStudentRole() throws Exception {
        String email = uniqueEmail("student");
        String token = registerAndGetToken(email, "Password@123");
        assertThat(token).isNotBlank();

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"%s","password":"Password@123"}
                                """.formatted(email)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.role").value("STUDENT"))
                .andExpect(jsonPath("$.token").isNotEmpty());
    }

    @Test
    void malformedBearerTokenReturns401JsonNot500() throws Exception {
        mockMvc.perform(get("/api/student/orders")
                        .header("Authorization", "Bearer garbage.token.value"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(jsonPath("$.error").value("Unauthorized"));
    }

    @Test
    void expiredWellFormedJwtReturns401Json() throws Exception {
        String email = uniqueEmail("expired-token");
        registerAndGetToken(email, "Password@123");

        long now = System.currentTimeMillis();
        // Well-formed, correctly signed — but expired 1 hour ago (M-R1).
        String expired = mintToken(email, jwtSecret, now - 7_200_000, now - 3_600_000);

        mockMvc.perform(get("/api/student/orders")
                        .header("Authorization", "Bearer " + expired))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status").value(401));
    }

    @Test
    void tamperedSignatureJwtReturns401Json() throws Exception {
        String email = uniqueEmail("tampered-token");
        registerAndGetToken(email, "Password@123");

        long now = System.currentTimeMillis();
        // Unexpired and well-formed, but signed with the wrong secret (M-R1).
        String forged = mintToken(email, "tampered-signing-secret-at-least-32-bytes!!",
                now, now + 3_600_000);

        mockMvc.perform(get("/api/student/orders")
                        .header("Authorization", "Bearer " + forged))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status").value(401));
    }

    @Test
    void tokenWithoutExpirationReturns401Json() throws Exception {
        String email = uniqueEmail("no-exp-token");
        registerAndGetToken(email, "Password@123");

        // Correctly signed with the real test secret, but carries no exp claim:
        // JwtService.extractClaims must reject it instead of accepting it perpetually (L-R3/M-1).
        String noExpiration = mintTokenWithoutExpiration(email, jwtSecret, System.currentTimeMillis());

        mockMvc.perform(get("/api/student/orders")
                        .header("Authorization", "Bearer " + noExpiration))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status").value(401));
    }

    @Test
    void studentCallingAdminEndpointReturns403Json() throws Exception {
        String email = uniqueEmail("student-admin-check");
        String token = registerAndGetToken(email, "Password@123");

        mockMvc.perform(get("/api/admin/orders")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status").value(403))
                .andExpect(jsonPath("$.error").value("Forbidden"));
    }

    @Test
    void inactiveUserCannotLogin() throws Exception {
        String email = uniqueEmail("inactive");
        registerAndGetToken(email, "Password@123");

        userRepository.findByEmail(email).ifPresent(user -> {
            user.setActive(false);
            userRepository.save(user);
        });

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"%s","password":"Password@123"}
                                """.formatted(email)))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void inactiveUserWithExistingJwtIsBlocked() throws Exception {
        String email = uniqueEmail("inactive-token");
        String token = registerAndGetToken(email, "Password@123");

        // Token works while the account is active.
        mockMvc.perform(get("/api/student/orders")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk());

        userRepository.findByEmail(email).ifPresent(user -> {
            user.setActive(false);
            userRepository.save(user);
        });

        // The previously issued (still unexpired) JWT must now be rejected:
        // JwtAuthFilter checks isEnabled() on the freshly loaded principal.
        mockMvc.perform(get("/api/student/orders")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status").value(401));
    }

    @Test
    void studentCannotReadAnotherStudentsOrder() throws Exception {
        String emailA = uniqueEmail("owner");
        String emailB = uniqueEmail("intruder");
        String tokenA = registerAndGetToken(emailA, "Password@123");
        String tokenB = registerAndGetToken(emailB, "Password@123");

        Category category = categoryRepository.findByName("Test Category").orElseGet(() ->
                categoryRepository.save(Category.builder()
                        .name("Test Category").displayOrder(99).build()));
        MenuItem item = menuItemRepository.save(MenuItem.builder()
                .category(category).name("Test Item " + UUID.randomUUID().toString().substring(0, 6))
                .price(new BigDecimal("50.00")).available(true).veg(true).build());

        // Day 2 checkout consumes today's published menu stock.
        DailyMenu todayMenu = dailyMenuRepository.findByMenuDate(java.time.LocalDate.now())
                .orElseGet(() -> dailyMenuRepository.save(DailyMenu.builder()
                        .menuDate(java.time.LocalDate.now())
                        .status(DailyMenu.Status.PUBLISHED)
                        .publishedAt(java.time.LocalDateTime.now())
                        .build()));
        if (todayMenu.getStatus() != DailyMenu.Status.PUBLISHED) {
            todayMenu.setStatus(DailyMenu.Status.PUBLISHED);
            todayMenu.setPublishedAt(java.time.LocalDateTime.now());
            dailyMenuRepository.save(todayMenu);
        }
        if (dailyMenuItemRepository.findByDailyMenuIdAndMenuItemId(todayMenu.getId(), item.getId()).isEmpty()) {
            dailyMenuItemRepository.save(DailyMenuItem.builder()
                    .dailyMenu(todayMenu).menuItem(item).stockQuantity(10).available(true).build());
        }

        mockMvc.perform(post("/api/student/cart/add")
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"menuItemId":%d,"quantity":2}
                                """.formatted(item.getId())))
                .andExpect(status().isOk());

        MvcResult placed = mockMvc.perform(post("/api/student/orders/place")
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"paymentMethod":"CASH","notes":"test order"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PLACED"))
                .andExpect(jsonPath("$.paymentStatus").value("UNPAID"))
                .andReturn();

        long orderId = objectMapper.readTree(placed.getResponse().getContentAsString())
                .get("id").asLong();

        // Owner can read it.
        mockMvc.perform(get("/api/student/orders/{id}", orderId)
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(orderId));

        // Another student gets 404 (order existence is not leaked).
        mockMvc.perform(get("/api/student/orders/{id}", orderId)
                        .header("Authorization", "Bearer " + tokenB))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value(404));
    }
}
