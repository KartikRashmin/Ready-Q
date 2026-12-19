package com.canteen.canteen_management.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Map;

public record AdminDailySummaryResponse(
        LocalDate date,
        long totalOrders,
        Map<String, Long> countsByStatus,
        BigDecimal totalPaidSales) {
}
