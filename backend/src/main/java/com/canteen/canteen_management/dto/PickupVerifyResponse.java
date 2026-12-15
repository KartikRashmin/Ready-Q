package com.canteen.canteen_management.dto;

import com.canteen.canteen_management.entity.Order;

public record PickupVerifyResponse(
        String token,
        Long orderId,
        Order.OrderStatus status,
        Order.PaymentStatus paymentStatus) {
}
