package com.canteen.canteen_management.dto;

import java.math.BigDecimal;
import java.util.List;

public record CartResponse(
        List<CartItemResponse> items,
        BigDecimal totalAmount,
        int itemCount) {

    public static CartResponse empty() {
        return new CartResponse(List.of(), BigDecimal.ZERO, 0);
    }
}
