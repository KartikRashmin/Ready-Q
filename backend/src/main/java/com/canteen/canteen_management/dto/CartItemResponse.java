package com.canteen.canteen_management.dto;

import java.math.BigDecimal;

public record CartItemResponse(
        Long menuItemId,
        String name,
        BigDecimal unitPrice,
        Integer quantity,
        BigDecimal lineTotal,
        boolean availableToday,
        Integer stockQuantity) {
}
