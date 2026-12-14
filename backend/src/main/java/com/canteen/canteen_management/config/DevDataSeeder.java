package com.canteen.canteen_management.config;

import com.canteen.canteen_management.entity.Category;
import com.canteen.canteen_management.entity.MenuItem;
import com.canteen.canteen_management.entity.User;
import com.canteen.canteen_management.repository.CategoryRepository;
import com.canteen.canteen_management.repository.MenuItemRepository;
import com.canteen.canteen_management.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;

// Local-dev-only seed data. Never active in the `test` profile or in production.
// Override the seed passwords via SEED_ADMIN_PASSWORD / SEED_STUDENT_PASSWORD env vars;
// the defaults below are public local-dev placeholders only.
@Component
@Profile("local")
@RequiredArgsConstructor
public class DevDataSeeder implements ApplicationRunner {

    private final UserRepository userRepository;
    private final CategoryRepository categoryRepository;
    private final MenuItemRepository menuItemRepository;
    private final PasswordEncoder passwordEncoder;

    @Value("${seed.admin.password:Admin@12345}")
    private String seedAdminPassword;

    @Value("${seed.student.password:Student@12345}")
    private String seedStudentPassword;

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        seedUser("Canteen Admin", "admin@canteen.local", seedAdminPassword, User.Role.ADMIN);
        seedUser("Demo Student", "student@canteen.local", seedStudentPassword, User.Role.STUDENT);

        Category mainCourse = seedCategory("Main Course", 1);
        Category snacks = seedCategory("Snacks", 2);
        Category beverages = seedCategory("Beverages", 3);

        if (menuItemRepository.count() == 0) {
            menuItemRepository.save(MenuItem.builder()
                    .category(mainCourse).name("Veg Biryani")
                    .description("Spiced vegetable biryani with raita")
                    .price(new BigDecimal("120.00")).prepTimeMinutes(15)
                    .available(true).veg(true).build());
            menuItemRepository.save(MenuItem.builder()
                    .category(mainCourse).name("Chicken Curry")
                    .description("Home-style chicken curry with rice")
                    .price(new BigDecimal("180.00")).prepTimeMinutes(20)
                    .available(true).veg(false).build());
            menuItemRepository.save(MenuItem.builder()
                    .category(snacks).name("Paneer Sandwich")
                    .description("Grilled paneer sandwich")
                    .price(new BigDecimal("80.00")).prepTimeMinutes(10)
                    .available(true).veg(true).build());
            menuItemRepository.save(MenuItem.builder()
                    .category(snacks).name("French Fries")
                    .description("Crispy salted fries")
                    .price(new BigDecimal("60.00")).prepTimeMinutes(8)
                    .available(true).veg(true).build());
            menuItemRepository.save(MenuItem.builder()
                    .category(beverages).name("Cold Coffee")
                    .description("Chilled blended cold coffee")
                    .price(new BigDecimal("90.00")).prepTimeMinutes(5)
                    .available(true).veg(true).build());
        }
    }

    private void seedUser(String name, String email, String password, User.Role role) {
        if (userRepository.existsByEmail(email)) {
            return;
        }
        userRepository.save(User.builder()
                .name(name)
                .email(email)
                .password(passwordEncoder.encode(password))
                .phone("9999999999")
                .role(role)
                .active(true)
                .build());
    }

    private Category seedCategory(String name, int displayOrder) {
        return categoryRepository.findByName(name)
                .orElseGet(() -> categoryRepository.save(Category.builder()
                        .name(name)
                        .displayOrder(displayOrder)
                        .build()));
    }
}
