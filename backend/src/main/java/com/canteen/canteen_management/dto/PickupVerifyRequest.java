package com.canteen.canteen_management.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;

@Data
public class PickupVerifyRequest {

    @NotBlank(message = "Pickup token is required")
    private String token;
}
