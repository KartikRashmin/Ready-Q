package com.canteen.canteen_management.controller;

import com.canteen.canteen_management.dto.OrderResponse;
import com.canteen.canteen_management.entity.Order;
import com.canteen.canteen_management.service.AdminOrderService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/admin/orders")
@RequiredArgsConstructor
public class AdminOrderController {

    private final AdminOrderService adminOrderService;

    // Get all orders in FIFO queue (oldest first)
    @GetMapping("/queue")
    public ResponseEntity<List<OrderResponse>> getOrderQueue() {
        return ResponseEntity.ok(adminOrderService.getOrderQueue());
    }

    // Get orders by status
    @GetMapping("/status/{status}")
    public ResponseEntity<List<OrderResponse>> getOrdersByStatus(@PathVariable Order.OrderStatus status) {
        return ResponseEntity.ok(adminOrderService.getOrdersByStatus(status));
    }

    // Get all orders (for admin dashboard overview)
    @GetMapping
    public ResponseEntity<List<OrderResponse>> getAllOrders() {
        return ResponseEntity.ok(adminOrderService.getAllOrders());
    }

    // Update order status (validated against the AGENTS lifecycle in AdminOrderService)
    @PatchMapping("/{orderId}/status")
    public ResponseEntity<OrderResponse> updateOrderStatus(
            @PathVariable Long orderId,
            @RequestParam Order.OrderStatus status) {
        return ResponseEntity.ok(adminOrderService.updateOrderStatus(orderId, status));
    }

    // Mark order as preparing
    @PatchMapping("/{orderId}/prepare")
    public ResponseEntity<OrderResponse> markPreparing(@PathVariable Long orderId) {
        return ResponseEntity.ok(adminOrderService.updateOrderStatus(orderId, Order.OrderStatus.PREPARING));
    }

    // Mark order as ready
    @PatchMapping("/{orderId}/ready")
    public ResponseEntity<OrderResponse> markReady(@PathVariable Long orderId) {
        return ResponseEntity.ok(adminOrderService.updateOrderStatus(orderId, Order.OrderStatus.READY));
    }

    // Mark order as collected (path kept as /complete for existing frontend compatibility)
    @PatchMapping("/{orderId}/complete")
    public ResponseEntity<OrderResponse> markCompleted(@PathVariable Long orderId) {
        return ResponseEntity.ok(adminOrderService.updateOrderStatus(orderId, Order.OrderStatus.COLLECTED));
    }

    // Get order details
    @GetMapping("/{orderId}")
    public ResponseEntity<OrderResponse> getOrderDetails(@PathVariable Long orderId) {
        return ResponseEntity.ok(adminOrderService.getOrderById(orderId));
    }

    // Pay-at-counter confirmation: cash received at the counter -> PAID (PAY_AT_COUNTER)
    @PostMapping("/{orderId}/confirm-payment")
    public ResponseEntity<OrderResponse> confirmPayment(@PathVariable Long orderId) {
        return ResponseEntity.ok(adminOrderService.confirmPayment(orderId));
    }

    @PostMapping("/{orderId}/cancel")
    public ResponseEntity<OrderResponse> cancelOrder(@PathVariable Long orderId) {
        return ResponseEntity.ok(adminOrderService.cancelOrder(orderId));
    }
}
