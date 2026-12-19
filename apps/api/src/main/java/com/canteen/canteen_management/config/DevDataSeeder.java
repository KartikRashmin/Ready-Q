package com.canteen.canteen_management.config;

import com.canteen.canteen_management.entity.Category;
import com.canteen.canteen_management.entity.DailyMenu;
import com.canteen.canteen_management.entity.DailyMenuItem;
import com.canteen.canteen_management.entity.MenuItem;
import com.canteen.canteen_management.entity.User;
import com.canteen.canteen_management.repository.CategoryRepository;
import com.canteen.canteen_management.repository.DailyMenuItemRepository;
import com.canteen.canteen_management.repository.DailyMenuRepository;
import com.canteen.canteen_management.repository.MenuItemRepository;
import com.canteen.canteen_management.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

// Local-dev-only seed data. Never active in the `test` profile or in production.
// Seed passwords come from app.seed.admin-password / app.seed.student-password in the
// local (git-ignored) config — there are deliberately no defaults in code. If a password
// is omitted, that seed user is skipped with a warning log instead of crashing startup.
@Component
@Profile("local")
@RequiredArgsConstructor
@Slf4j
public class DevDataSeeder implements ApplicationRunner {

    private final UserRepository userRepository;
    private final CategoryRepository categoryRepository;
    private final MenuItemRepository menuItemRepository;
    private final PasswordEncoder passwordEncoder;
    private final DailyMenuRepository dailyMenuRepository;
    private final DailyMenuItemRepository dailyMenuItemRepository;

    @Value("${app.seed.admin-password:}")
    private String seedAdminPassword;

    @Value("${app.seed.student-password:}")
    private String seedStudentPassword;

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        seedUser("Canteen Admin", "admin@canteen.local", seedAdminPassword, User.Role.ADMIN,
                "app.seed.admin-password");
        seedUser("Demo Student", "student@canteen.local", seedStudentPassword, User.Role.STUDENT,
                "app.seed.student-password");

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

        seedTodayMenu();
    }

    // Idempotent: only seeds when no menu exists for today; starter stock is 20 per catalog item.
    private void seedTodayMenu() {
        LocalDate today = LocalDate.now();
        if (dailyMenuRepository.findByMenuDate(today).isPresent()) {
            return;
        }
        DailyMenu menu = dailyMenuRepository.save(DailyMenu.builder()
                .menuDate(today)
                .status(DailyMenu.Status.PUBLISHED)
                .publishedAt(LocalDateTime.now())
                .build());
        menuItemRepository.findAll().forEach(item -> dailyMenuItemRepository.save(DailyMenuItem.builder()
                .dailyMenu(menu)
                .menuItem(item)
                .stockQuantity(20)
                .available(true)
                .build()));
    }

    private void seedUser(String name, String email, String password, User.Role role, String propertyName) {
        if (password == null || password.isBlank()) {
            log.warn("Skipping seed user {} — set {} in your local application-local.properties "
                    + "(see application-local.properties.example) to seed it.", email, propertyName);
            return;
        }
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
