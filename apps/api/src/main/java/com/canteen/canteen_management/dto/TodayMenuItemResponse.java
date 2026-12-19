package com.canteen.canteen_management.dto;

import com.canteen.canteen_management.entity.DailyMenuItem;

import java.math.BigDecimal;

public record TodayMenuItemResponse(
        Long menuItemId,
        String name,
        String description,
        BigDecimal price,
        Boolean veg,
        Long categoryId,
        String category,
        Integer stockQuantity,
        Boolean available) {

    public static TodayMenuItemResponse from(DailyMenuItem item) {
        // `available` = purchasable today: on today's published menu AND still sellable in the catalog.
        boolean purchasable = Boolean.TRUE.equals(item.getAvailable())
                && Boolean.TRUE.equals(item.getMenuItem().getAvailable());
        return new TodayMenuItemResponse(
                item.getMenuItem().getId(),
                item.getMenuItem().getName(),
                item.getMenuItem().getDescription(),
                item.getMenuItem().getPrice(),
                item.getMenuItem().getVeg(),
                item.getMenuItem().getCategory() != null ? item.getMenuItem().getCategory().getId() : null,
                item.getMenuItem().getCategory() != null ? item.getMenuItem().getCategory().getName() : null,
                item.getStockQuantity(),
                purchasable);
    }
}
