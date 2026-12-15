package com.canteen.canteen_management.service;

import com.canteen.canteen_management.dto.OrderResponse;
import com.canteen.canteen_management.entity.Order;
import com.canteen.canteen_management.exception.BadRequestException;
import com.canteen.canteen_management.exception.ConflictException;
import com.canteen.canteen_management.exception.ResourceNotFoundException;
import com.canteen.canteen_management.repository.OrderRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.util.EnumMap;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class AdminOrderService {

    private final OrderRepository orderRepository;
    private final SseService sseService;
    private final PaymentService paymentService;
    private final PickupService pickupService;

    // AGENTS lifecycle: PLACED -> ACCEPTED -> PREPARING -> READY -> COLLECTED
    // CANCELLED only from PLACED or ACCEPTED.
    private static final Map<Order.OrderStatus, Set<Order.OrderStatus>> ALLOWED_TRANSITIONS =
            new EnumMap<>(Order.OrderStatus.class);
    static {
        ALLOWED_TRANSITIONS.put(Order.OrderStatus.PLACED,
                EnumSet.of(Order.OrderStatus.ACCEPTED, Order.OrderStatus.CANCELLED));
        ALLOWED_TRANSITIONS.put(Order.OrderStatus.ACCEPTED,
                EnumSet.of(Order.OrderStatus.PREPARING, Order.OrderStatus.CANCELLED));
        ALLOWED_TRANSITIONS.put(Order.OrderStatus.PREPARING,
                EnumSet.of(Order.OrderStatus.READY));
        ALLOWED_TRANSITIONS.put(Order.OrderStatus.READY,
                EnumSet.of(Order.OrderStatus.COLLECTED));
        ALLOWED_TRANSITIONS.put(Order.OrderStatus.COLLECTED, EnumSet.noneOf(Order.OrderStatus.class));
        ALLOWED_TRANSITIONS.put(Order.OrderStatus.CANCELLED, EnumSet.noneOf(Order.OrderStatus.class));
    }

    private OrderResponse toResponse(Order order) {
        return OrderResponse.from(order, pickupService.tokenCodeFor(order));
    }

    private List<OrderResponse> toResponses(List<Order> orders) {
        var tokenCodes = pickupService.tokenCodesFor(orders);
        return orders.stream()
                .map(order -> OrderResponse.from(order, tokenCodes.get(order.getId())))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<OrderResponse> getOrderQueue() {
        return toResponses(orderRepository.findAllByOrderByCreatedAtAsc());
    }

    @Transactional(readOnly = true)
    public List<OrderResponse> getOrdersByStatus(Order.OrderStatus status) {
        return toResponses(orderRepository.findByStatus(status));
    }

    @Transactional(readOnly = true)
    public List<OrderResponse> getAllOrders() {
        return toResponses(orderRepository.findAll());
    }

    @Transactional
    public OrderResponse updateOrderStatus(Long orderId, Order.OrderStatus newStatus) {
        // Locked fetch serializes lifecycle changes on this order (pay/cancel/verify too).
        Order order = orderRepository.findByIdForUpdate(orderId)
                .orElseThrow(() -> new ResourceNotFoundException("Order not found"));

        Set<Order.OrderStatus> allowed = ALLOWED_TRANSITIONS.getOrDefault(order.getStatus(), Set.of());
        if (!allowed.contains(newStatus)) {
            throw new BadRequestException(
                    "Invalid order status transition: " + order.getStatus() + " -> " + newStatus);
        }

        // Safeguard: no back door. Generic CANCELLED runs the shared cancel logic
        // (restock + refund + token cancel); generic COLLECTED enforces PAID first.
        if (newStatus == Order.OrderStatus.CANCELLED) {
            Order cancelled = paymentService.cancelLockedOrder(order);
            return toResponse(cancelled);
        }
        if (newStatus == Order.OrderStatus.COLLECTED
                && order.getPaymentStatus() != Order.PaymentStatus.PAID) {
            throw new ConflictException("Order must be paid before it can be collected");
        }

        order.setStatus(newStatus);
        Order savedOrder = orderRepository.save(order);

        if (newStatus == Order.OrderStatus.COLLECTED) {
            pickupService.markUsedOnCollect(savedOrder);
        }

        if (newStatus == Order.OrderStatus.READY) {
            String itemSummary = order.getOrderItems().stream()
                .map(item -> String.format("%dx %s", item.getQuantity(), item.getItemName()))
                .reduce((left, right) -> left + ", " + right)
                .orElse("your order");

            Long notifyUserId = order.getUser().getId();
            String message = "Your order is ready: " + itemSummary + ". Please pick it up before it gets cold.";
            // Fire only after the transaction commits, so a rolled-back READY never notifies.
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    sseService.sendNotification(notifyUserId, "order-ready", message);
                }
            });
        }

        return toResponse(savedOrder);
    }

    @Transactional
    public OrderResponse confirmPayment(Long orderId) {
        Order order = paymentService.confirmPaymentAtCounter(orderId);
        return toResponse(order);
    }

    @Transactional
    public OrderResponse cancelOrder(Long orderId) {
        Order order = orderRepository.findByIdForUpdate(orderId)
                .orElseThrow(() -> new ResourceNotFoundException("Order not found"));
        Order cancelled = paymentService.cancelLockedOrder(order);
        return toResponse(cancelled);
    }

    @Transactional(readOnly = true)
    public OrderResponse getOrderById(Long orderId) {
        Order order = orderRepository.findWithItemsById(orderId)
                .orElseThrow(() -> new ResourceNotFoundException("Order not found"));
        return toResponse(order);
    }
}
