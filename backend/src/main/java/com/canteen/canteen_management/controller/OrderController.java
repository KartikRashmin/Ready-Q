package com.canteen.canteen_management.controller;

import com.canteen.canteen_management.config.CustomUserPrincipal;
import com.canteen.canteen_management.dto.OrderRequestDto;
import com.canteen.canteen_management.dto.OrderResponse;
import com.canteen.canteen_management.service.OrderService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/student/orders")
@RequiredArgsConstructor
public class OrderController {

    private final OrderService orderService;

    @PostMapping("/place")
    public ResponseEntity<OrderResponse> placeOrder(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @Valid @RequestBody OrderRequestDto dto) {
        return ResponseEntity.ok(orderService.placeOrder(principal.getId(), dto));
    }

    @GetMapping
    public ResponseEntity<List<OrderResponse>> getMyOrders(
            @AuthenticationPrincipal CustomUserPrincipal principal) {
        return ResponseEntity.ok(orderService.getUserOrders(principal.getId()));
    }

    @GetMapping("/{orderId}")
    public ResponseEntity<OrderResponse> getOrder(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @PathVariable Long orderId) {
        return ResponseEntity.ok(orderService.getOrderByIdForUser(orderId, principal.getId()));
    }

    // Simulated (demo) payment: the server verifies the amount from the DB order itself;
    // no amount is accepted from the client.
    @PostMapping("/{orderId}/pay-simulated")
    public ResponseEntity<OrderResponse> paySimulated(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @PathVariable Long orderId) {
        return ResponseEntity.ok(orderService.paySimulated(orderId, principal.getId()));
    }

    @PostMapping("/{orderId}/cancel")
    public ResponseEntity<OrderResponse> cancelOrder(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @PathVariable Long orderId) {
        return ResponseEntity.ok(orderService.cancelOrder(orderId, principal.getId()));
    }
}
