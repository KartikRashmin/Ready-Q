package com.canteen.canteen_management.service;

import com.canteen.canteen_management.dto.AdminDailySummaryResponse;
import com.canteen.canteen_management.entity.Order;
import com.canteen.canteen_management.repository.OrderRepository;
import com.canteen.canteen_management.repository.PaymentRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class AdminSummaryService {

    private final OrderRepository orderRepository;
    private final PaymentRepository paymentRepository;

    @Transactional(readOnly = true)
    public AdminDailySummaryResponse getTodaySummary() {
        LocalDate today = LocalDate.now();
        LocalDateTime start = today.atStartOfDay();
        LocalDateTime end = today.plusDays(1).atStartOfDay();

        long totalOrders = orderRepository
                .countByCreatedAtGreaterThanEqualAndCreatedAtLessThan(start, end);

        Map<String, Long> countsByStatus = new LinkedHashMap<>();
        for (Order.OrderStatus status : Order.OrderStatus.values()) {
            countsByStatus.put(status.name(), orderRepository
                    .countByStatusAndCreatedAtGreaterThanEqualAndCreatedAtLessThan(status, start, end));
        }

        // Paid sales are keyed by when money was confirmed (paid_at), not order creation.
        var totalPaidSales = paymentRepository.sumPaidBetween(Order.PaymentStatus.PAID, start, end);

        return new AdminDailySummaryResponse(today, totalOrders, countsByStatus, totalPaidSales);
    }
}
