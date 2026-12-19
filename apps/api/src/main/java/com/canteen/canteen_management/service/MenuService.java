package com.canteen.canteen_management.service;

import com.canteen.canteen_management.dto.CategoryResponse;
import com.canteen.canteen_management.dto.MenuItemDto;
import com.canteen.canteen_management.dto.MenuItemResponse;
import com.canteen.canteen_management.entity.Category;
import com.canteen.canteen_management.entity.MenuItem;
import com.canteen.canteen_management.exception.ConflictException;
import com.canteen.canteen_management.exception.ResourceNotFoundException;
import com.canteen.canteen_management.repository.CartItemRepository;
import com.canteen.canteen_management.repository.CategoryRepository;
import com.canteen.canteen_management.repository.DailyMenuItemRepository;
import com.canteen.canteen_management.repository.MenuItemRepository;
import com.canteen.canteen_management.repository.OrderItemRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@RequiredArgsConstructor
public class MenuService {

    private final MenuItemRepository menuItemRepository;
    private final CategoryRepository categoryRepository;
    private final OrderItemRepository orderItemRepository;
    private final DailyMenuItemRepository dailyMenuItemRepository;
    private final CartItemRepository cartItemRepository;

    @Transactional(readOnly = true)
    public List<MenuItemResponse> getAvailableItems() {
        return menuItemRepository.findByAvailableTrue().stream()
                .map(MenuItemResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public List<MenuItemResponse> getAllItems() {
        return menuItemRepository.findAll().stream()
                .map(MenuItemResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public List<MenuItemResponse> getItemsByCategory(Long categoryId) {
        return menuItemRepository.findByCategoryIdAndAvailableTrue(categoryId).stream()
                .map(MenuItemResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public List<CategoryResponse> getAllCategories() {
        return categoryRepository.findAllByOrderByDisplayOrderAsc().stream()
                .map(CategoryResponse::from).toList();
    }

    @Transactional
    public MenuItemResponse addItem(MenuItemDto dto) {
        Category category = categoryRepository.findById(dto.getCategoryId())
                .orElseThrow(() -> new ResourceNotFoundException("Category not found"));

        MenuItem item = MenuItem.builder()
                .category(category)
                .name(dto.getName())
                .description(dto.getDescription())
                .price(dto.getPrice())
                .prepTimeMinutes(dto.getPrepTimeMinutes())
                .available(dto.getAvailable() != null ? dto.getAvailable() : true)
                .veg(dto.getVeg() != null ? dto.getVeg() : true)
                .imageUrl(dto.getImageUrl())
                .build();

        return MenuItemResponse.from(menuItemRepository.save(item));
    }

    @Transactional
    public MenuItemResponse updateItem(Long id, MenuItemDto dto) {
        MenuItem item = menuItemRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Item not found"));

        Category category = categoryRepository.findById(dto.getCategoryId())
                .orElseThrow(() -> new ResourceNotFoundException("Category not found"));

        item.setCategory(category);
        item.setName(dto.getName());
        item.setDescription(dto.getDescription());
        item.setPrice(dto.getPrice());
        item.setPrepTimeMinutes(dto.getPrepTimeMinutes());
        if (dto.getAvailable() != null) {
            item.setAvailable(dto.getAvailable());
        }
        if (dto.getVeg() != null) {
            item.setVeg(dto.getVeg());
        }
        item.setImageUrl(dto.getImageUrl());

        return MenuItemResponse.from(menuItemRepository.save(item));
    }

    @Transactional
    public MenuItemResponse toggleAvailability(Long id) {
        MenuItem item = menuItemRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Item not found"));
        item.setAvailable(!Boolean.TRUE.equals(item.getAvailable()));
        return MenuItemResponse.from(menuItemRepository.save(item));
    }

    @Transactional
    public void deleteItem(Long id) {
        MenuItem item = menuItemRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Item not found"));

        if (orderItemRepository.existsByMenuItemId(id)
                || dailyMenuItemRepository.existsByMenuItemId(id)
                || cartItemRepository.existsByMenuItemId(id)) {
            throw new ConflictException(
                    "Cannot delete a menu item referenced by orders, daily menus, or carts; mark it unavailable instead");
        }

        menuItemRepository.delete(item);
    }
}
