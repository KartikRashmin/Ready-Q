package com.canteen.canteen_management.dto;

import com.canteen.canteen_management.entity.Order;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class OrderRequestDto {

    @NotNull(message = "Payment method is required")
    private Order.PaymentMethod paymentMethod;

    // Aligned to the VARCHAR(255) notes column in V1/entity (reviewer M1).
    @Size(max = 255, message = "Notes must be at most 255 characters")
    private String notes;
}
