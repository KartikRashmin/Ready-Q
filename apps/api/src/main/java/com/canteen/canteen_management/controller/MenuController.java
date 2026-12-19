package com.canteen.canteen_management.controller;

import com.canteen.canteen_management.dto.CategoryResponse;
import com.canteen.canteen_management.dto.MenuItemDto;
import com.canteen.canteen_management.dto.MenuItemResponse;
import com.canteen.canteen_management.dto.TodayMenuResponse;
import com.canteen.canteen_management.service.DailyMenuService;
import com.canteen.canteen_management.service.MenuService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequiredArgsConstructor
public class MenuController {

    private final MenuService menuService;
    private final DailyMenuService dailyMenuService;

    // ─── Public endpoints ───────────────────────────────

    @GetMapping("/api/menu/today")
    public ResponseEntity<TodayMenuResponse> getTodayMenu() {
        return ResponseEntity.ok(dailyMenuService.getTodayMenu());
    }

    @GetMapping("/api/menu")
    public ResponseEntity<List<MenuItemResponse>> getAvailableItems() {
        return ResponseEntity.ok(menuService.getAvailableItems());
    }

    @GetMapping("/api/menu/category/{categoryId}")
    public ResponseEntity<List<MenuItemResponse>> getItemsByCategory(@PathVariable Long categoryId) {
        return ResponseEntity.ok(menuService.getItemsByCategory(categoryId));
    }

    @GetMapping("/api/menu/categories")
    public ResponseEntity<List<CategoryResponse>> getAllCategories() {
        return ResponseEntity.ok(menuService.getAllCategories());
    }

    // ─── Admin endpoints ──────────────────────────────

    @GetMapping("/api/admin/menu")
    public ResponseEntity<List<MenuItemResponse>> getAllItems() {
        return ResponseEntity.ok(menuService.getAllItems());
    }

    @PostMapping("/api/admin/menu")
    public ResponseEntity<MenuItemResponse> addItem(@Valid @RequestBody MenuItemDto dto) {
        return ResponseEntity.ok(menuService.addItem(dto));
    }

    @PutMapping("/api/admin/menu/{id}")
    public ResponseEntity<MenuItemResponse> updateItem(@PathVariable Long id,
                                                       @Valid @RequestBody MenuItemDto dto) {
        return ResponseEntity.ok(menuService.updateItem(id, dto));
    }

    @PatchMapping("/api/admin/menu/{id}/toggle")
    public ResponseEntity<MenuItemResponse> toggleAvailability(@PathVariable Long id) {
        return ResponseEntity.ok(menuService.toggleAvailability(id));
    }

    @DeleteMapping("/api/admin/menu/{id}")
    public ResponseEntity<Void> deleteItem(@PathVariable Long id) {
        menuService.deleteItem(id);
        return ResponseEntity.noContent().build();
    }
}
