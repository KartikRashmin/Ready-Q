package com.canteen.canteen_management.dto;

import com.canteen.canteen_management.entity.DailyMenuItem;

import java.math.BigDecimal;

public record DailyMenuItemResponse(
        Long menuItemId,
        String name,
        BigDecimal price,
        Boolean veg,
        String categoryName,
        Integer stockQuantity,
        Boolean available) {

    public static DailyMenuItemResponse from(DailyMenuItem item) {
        return new DailyMenuItemResponse(
                item.getMenuItem().getId(),
                item.getMenuItem().getName(),
                item.getMenuItem().getPrice(),
                item.getMenuItem().getVeg(),
                item.getMenuItem().getCategory() != null ? item.getMenuItem().getCategory().getName() : null,
                item.getStockQuantity(),
                item.getAvailable());
    }
}
