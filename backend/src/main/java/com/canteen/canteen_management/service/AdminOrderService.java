package com.canteen.canteen_management.service;

import com.canteen.canteen_management.dto.OrderResponse;
import com.canteen.canteen_management.entity.Order;
import com.canteen.canteen_management.exception.BadRequestException;
import com.canteen.canteen_management.exception.ResourceNotFoundException;
import com.canteen.canteen_management.repository.OrderRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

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

    @Transactional(readOnly = true)
    public List<OrderResponse> getOrderQueue() {
        return orderRepository.findAllByOrderByCreatedAtAsc().stream()
                .map(OrderResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public List<OrderResponse> getOrdersByStatus(Order.OrderStatus status) {
        return orderRepository.findByStatus(status).stream()
                .map(OrderResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public List<OrderResponse> getAllOrders() {
        return orderRepository.findAll().stream()
                .map(OrderResponse::from).toList();
    }

    @Transactional
    public OrderResponse updateOrderStatus(Long orderId, Order.OrderStatus newStatus) {
        Order order = orderRepository.findById(orderId)
                .orElseThrow(() -> new ResourceNotFoundException("Order not found"));

        Set<Order.OrderStatus> allowed = ALLOWED_TRANSITIONS.getOrDefault(order.getStatus(), Set.of());
        if (!allowed.contains(newStatus)) {
            throw new BadRequestException(
                    "Invalid order status transition: " + order.getStatus() + " -> " + newStatus);
        }

        order.setStatus(newStatus);
        Order savedOrder = orderRepository.save(order);

        if (newStatus == Order.OrderStatus.READY) {
            String itemSummary = order.getOrderItems().stream()
                .map(item -> String.format("%dx %s", item.getQuantity(), item.getItemName()))
                .reduce((left, right) -> left + ", " + right)
                .orElse("your order");

            sseService.sendNotification(
                    order.getUser().getId(),
                    "order-ready",
                "Your order is ready: " + itemSummary + ". Please pick it up before it gets cold."
            );
        }

        return OrderResponse.from(savedOrder);
    }

    @Transactional(readOnly = true)
    public OrderResponse getOrderById(Long orderId) {
        Order order = orderRepository.findWithItemsById(orderId)
                .orElseThrow(() -> new ResourceNotFoundException("Order not found"));
        return OrderResponse.from(order);
    }
}
