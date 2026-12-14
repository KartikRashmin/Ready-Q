package com.canteen.canteen_management;

import com.canteen.canteen_management.entity.Category;
import com.canteen.canteen_management.entity.MenuItem;
import com.canteen.canteen_management.repository.CategoryRepository;
import com.canteen.canteen_management.repository.MenuItemRepository;
import com.canteen.canteen_management.repository.UserRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.math.BigDecimal;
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
