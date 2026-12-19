package com.canteen.canteen_management.dto;

import com.canteen.canteen_management.entity.MenuItem;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record MenuItemResponse(
        Long id,
        Long categoryId,
        String categoryName,
        String name,
        String description,
        BigDecimal price,
        Integer prepTimeMinutes,
        Boolean available,
        Boolean veg,
        String imageUrl,
        LocalDateTime createdAt) {

    public static MenuItemResponse from(MenuItem item) {
        return new MenuItemResponse(
                item.getId(),
                item.getCategory() != null ? item.getCategory().getId() : null,
                item.getCategory() != null ? item.getCategory().getName() : null,
                item.getName(),
                item.getDescription(),
                item.getPrice(),
                item.getPrepTimeMinutes(),
                item.getAvailable(),
                item.getVeg(),
                item.getImageUrl(),
                item.getCreatedAt());
    }
}
