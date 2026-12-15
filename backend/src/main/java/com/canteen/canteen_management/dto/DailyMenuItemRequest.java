package com.canteen.canteen_management.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.Data;

@Data
public class DailyMenuItemRequest {

    @NotNull(message = "Menu item is required")
    private Long menuItemId;

    @NotNull(message = "Stock quantity is required")
    @Min(value = 0, message = "Stock quantity must be zero or more")
    private Integer stockQuantity;

    private Boolean available;
}
