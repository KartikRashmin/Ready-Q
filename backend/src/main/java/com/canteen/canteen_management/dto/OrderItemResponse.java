package com.canteen.canteen_management.dto;

import com.canteen.canteen_management.entity.OrderItem;

import java.math.BigDecimal;

public record OrderItemResponse(
        Long id,
        Long menuItemId,
        String itemName,
        Integer quantity,
        BigDecimal unitPrice) {

    public static OrderItemResponse from(OrderItem item) {
        return new OrderItemResponse(
                item.getId(),
                item.getMenuItem() != null ? item.getMenuItem().getId() : null,
                item.getItemName(),
                item.getQuantity(),
                item.getUnitPrice());
    }
}
