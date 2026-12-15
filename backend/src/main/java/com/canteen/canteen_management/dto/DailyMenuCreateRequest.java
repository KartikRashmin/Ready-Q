package com.canteen.canteen_management.dto;

import jakarta.validation.constraints.NotNull;
import lombok.Data;

import java.time.LocalDate;

@Data
public class DailyMenuCreateRequest {

    @NotNull(message = "Menu date is required")
    private LocalDate menuDate;
}
