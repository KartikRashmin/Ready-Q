package com.canteen.canteen_management.dto;

import com.canteen.canteen_management.entity.Order;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

// Deliberately excludes User email/phone/active: only the owning user's id is exposed.
public record OrderResponse(
        Long id,
        Long userId,
        Long dailyMenuId,
        String pickupToken,
        BigDecimal totalPrice,
        Order.OrderStatus status,
        Order.PaymentStatus paymentStatus,
        Order.PaymentMethod paymentMethod,
        String notes,
        LocalDateTime createdAt,
        LocalDateTime updatedAt,
        List<OrderItemResponse> items) {

    // pickupToken is the opaque pickup code. Callers must only map orders their audience
    // is authorized to see (owning student, or admin endpoints).
    public static OrderResponse from(Order order, String pickupToken) {
        List<OrderItemResponse> items = order.getOrderItems() == null
                ? List.of()
                : order.getOrderItems().stream().map(OrderItemResponse::from).toList();
        return new OrderResponse(
                order.getId(),
                order.getUser() != null ? order.getUser().getId() : null,
                order.getDailyMenu() != null ? order.getDailyMenu().getId() : null,
                pickupToken,
                order.getTotalPrice(),
                order.getStatus(),
                order.getPaymentStatus(),
                order.getPaymentMethod(),
                order.getNotes(),
                order.getCreatedAt(),
                order.getUpdatedAt(),
                items);
    }
}
