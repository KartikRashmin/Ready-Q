package com.canteen.canteen_management;

import com.canteen.canteen_management.entity.User;
import com.canteen.canteen_management.repository.UserRepository;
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

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// Day 5: /actuator/health must be anonymously reachable for cloud probes (200 UP),
// while every other actuator endpoint stays unexposed (404 even when authenticated).
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ActuatorHealthIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    private final ObjectMapper objectMapper = new ObjectMapper();

    @Test
    void healthEndpointReturns200Anonymously() throws Exception {
        MvcResult result = mockMvc.perform(get("/actuator/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"))
                .andReturn();

        // show-details=never: anonymous probe callers must not see component details.
        var body = objectMapper.readTree(result.getResponse().getContentAsString());
        assertThat(body.has("components")).isFalse();
        assertThat(body.has("details")).isFalse();
    }

    @Test
    void envEndpointIsNotExposedEvenWhenAuthenticated() throws Exception {
        String email = "actuator-admin-" + UUID.randomUUID().toString().substring(0, 8) + "@test.local";
        userRepository.save(User.builder()
                .name("Actuator Admin").email(email)
                .password(passwordEncoder.encode("Password@123"))
                .phone("9999999999").role(User.Role.ADMIN).active(true).build());

        MvcResult login = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"%s","password":"Password@123"}
                                """.formatted(email)))
                .andExpect(status().isOk())
                .andReturn();
        String token = objectMapper.readTree(login.getResponse().getContentAsString())
                .get("token").asText();
        assertThat(token).isNotBlank();

        // Only "health" is in management.endpoints.web.exposure.include.
        mockMvc.perform(get("/actuator/env")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isNotFound());
    }
}
