package com.canteen.canteen_management.dto;

import com.canteen.canteen_management.entity.Order;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class OrderRequestDto {

    @NotNull(message = "Payment method is required")
    private Order.PaymentMethod paymentMethod;

    @Size(max = 500, message = "Notes must be at most 500 characters")
    private String notes;
}
