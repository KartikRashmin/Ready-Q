package com.canteen.canteen_management.service;

import com.canteen.canteen_management.entity.Order;
import com.canteen.canteen_management.entity.OrderItem;
import com.canteen.canteen_management.entity.Payment;
import com.canteen.canteen_management.entity.PickupToken;
import com.canteen.canteen_management.exception.ConflictException;
import com.canteen.canteen_management.exception.ResourceNotFoundException;
import com.canteen.canteen_management.repository.DailyMenuItemRepository;
import com.canteen.canteen_management.repository.OrderItemRepository;
import com.canteen.canteen_management.repository.OrderRepository;
import com.canteen.canteen_management.repository.PaymentRepository;
import com.canteen.canteen_management.repository.PickupTokenRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.List;

// Payment rows + cancel-restock are the single writer path for paymentStatus mirrors.
// All methods lock the order row first (global order: order -> token/payment -> stock),
// except createUnpaidPayment which runs inside the placement transaction.
@Service
@RequiredArgsConstructor
@Slf4j
public class PaymentService {

    private final PaymentRepository paymentRepository;
    private final PickupTokenRepository pickupTokenRepository;
    private final OrderRepository orderRepository;
    private final OrderItemRepository orderItemRepository;
    private final DailyMenuItemRepository dailyMenuItemRepository;

    @Transactional
    public Payment createUnpaidPayment(Order order, Order.PaymentMethod method) {
        return paymentRepository.save(Payment.builder()
                .order(order)
                .amount(order.getTotalPrice())
                .method(method)
                .status(Order.PaymentStatus.UNPAID)
                .build());
    }

    @Transactional
    public Order paySimulated(Long orderId, Long userId) {
        Order order = orderRepository.findByIdForUpdate(orderId)
                .orElseThrow(() -> new ResourceNotFoundException("Order not found"));
        if (order.getUser() == null || !userId.equals(order.getUser().getId())) {
            throw new ResourceNotFoundException("Order not found");
        }
        return markPaid(order, Payment.Mode.SIMULATED);
    }

    @Transactional
    public Order confirmPaymentAtCounter(Long orderId) {
        Order order = orderRepository.findByIdForUpdate(orderId)
                .orElseThrow(() -> new ResourceNotFoundException("Order not found"));
        return markPaid(order, Payment.Mode.PAY_AT_COUNTER);
    }

    private Order markPaid(Order order, Payment.Mode mode) {
        Payment payment = paymentRepository.findByOrderIdForUpdate(order.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Payment not found for order"));
        if (order.getStatus() == Order.OrderStatus.CANCELLED
                || order.getStatus() == Order.OrderStatus.COLLECTED) {
            throw new ConflictException("Order in status " + order.getStatus() + " cannot be paid");
        }
        if (payment.getStatus() != Order.PaymentStatus.UNPAID) {
            throw new ConflictException("Order is already " + payment.getStatus());
        }
        // Amount is never taken from the client: it was fixed server-side at placement
        // and is re-checked against the order total here.
        payment.setAmount(order.getTotalPrice());
        payment.setStatus(Order.PaymentStatus.PAID);
        payment.setMode(mode);
        payment.setPaidAt(LocalDateTime.now());
        paymentRepository.save(payment);

        order.setPaymentStatus(Order.PaymentStatus.PAID);
        return orderRepository.save(order);
    }

    // Shared cancel path (student endpoint, admin endpoint, generic status PATCH -> CANCELLED).
    // Caller must already hold the order row lock (findByIdForUpdate) and have authorized
    // the actor (owner or admin). Rolls back with the caller's transaction on any failure.
    @Transactional
    public Order cancelLockedOrder(Order order) {
        if (order.getStatus() != Order.OrderStatus.PLACED
                && order.getStatus() != Order.OrderStatus.ACCEPTED) {
            throw new ConflictException("Order cannot be cancelled in status " + order.getStatus());
        }

        pickupTokenRepository.findByOrderIdForUpdate(order.getId())
                .filter(token -> token.getStatus() == PickupToken.Status.ACTIVE)
                .ifPresent(token -> {
                    token.setStatus(PickupToken.Status.CANCELLED);
                    pickupTokenRepository.save(token);
                });

        restoreStock(order);

        paymentRepository.findByOrderIdForUpdate(order.getId()).ifPresent(payment -> {
            if (payment.getStatus() == Order.PaymentStatus.PAID) {
                payment.setStatus(Order.PaymentStatus.REFUNDED);
                paymentRepository.save(payment);
                order.setPaymentStatus(Order.PaymentStatus.REFUNDED);
            }
        });

        order.setStatus(Order.OrderStatus.CANCELLED);
        return orderRepository.save(order);
    }

    private void restoreStock(Order order) {
        if (order.getDailyMenu() == null) {
            return; // Legacy pre-daily-menu order: nothing was ever decremented.
        }
        List<OrderItem> items = orderItemRepository.findByOrderId(order.getId());
        // Sorted by menuItemId (nulls last), matching checkout's lock acquisition order.
        // menuItem is nullable by design (ON DELETE SET NULL history preservation): a line
        // whose catalog item vanished has nothing to restock and is skipped, never NPEs.
        items.sort(Comparator.comparing(
                (OrderItem item) -> item.getMenuItem() == null ? Long.MAX_VALUE : item.getMenuItem().getId()));
        for (OrderItem item : items) {
            if (item.getMenuItem() == null) {
                log.warn("Cancel restock skipped for order {} item {}: menu item no longer exists",
                        order.getId(), item.getId());
                continue;
            }
            int rows = dailyMenuItemRepository.restoreStock(
                    order.getDailyMenu().getId(), item.getMenuItem().getId(), item.getQuantity());
            if (rows == 0) {
                // Daily-menu line vanished after placement: nowhere to restock to; proceed + warn.
                log.warn("Cancel restock found no daily-menu line for order {} menuItem {} (dailyMenu {})",
                        order.getId(), item.getMenuItem().getId(), order.getDailyMenu().getId());
            }
        }
    }
}
