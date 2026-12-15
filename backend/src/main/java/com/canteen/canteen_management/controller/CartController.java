package com.canteen.canteen_management.controller;

import com.canteen.canteen_management.config.CustomUserPrincipal;
import com.canteen.canteen_management.dto.CartItemDto;
import com.canteen.canteen_management.dto.CartResponse;
import com.canteen.canteen_management.service.CartService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;

@RestController
@RequestMapping("/api/student/cart")
@RequiredArgsConstructor
public class CartController {

    private final CartService cartService;

    @GetMapping
    public ResponseEntity<CartResponse> getCart(
            @AuthenticationPrincipal CustomUserPrincipal principal) {
        return ResponseEntity.ok(cartService.getCart(principal.getId()));
    }

    @PostMapping("/add")
    public ResponseEntity<CartResponse> addToCart(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @Valid @RequestBody CartItemDto dto) {
        return ResponseEntity.ok(cartService.addToCart(principal.getId(), dto));
    }

    @PutMapping("/update/{menuItemId}")
    public ResponseEntity<CartResponse> updateItem(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @PathVariable Long menuItemId,
            @RequestParam Integer quantity) {
        return ResponseEntity.ok(cartService.updateCartItem(
                principal.getId(), menuItemId, quantity));
    }

    @DeleteMapping("/items/{menuItemId}")
    public ResponseEntity<CartResponse> removeItem(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @PathVariable Long menuItemId) {
        return ResponseEntity.ok(cartService.removeCartItem(principal.getId(), menuItemId));
    }

    @DeleteMapping("/clear")
    public ResponseEntity<Void> clearCart(
            @AuthenticationPrincipal CustomUserPrincipal principal) {
        cartService.clearCart(principal.getId());
        return ResponseEntity.noContent().build();
    }

    // Kept for compatibility; clients should prefer CartResponse.totalAmount from GET /api/student/cart.
    @GetMapping("/total")
    public ResponseEntity<BigDecimal> getTotal(
            @AuthenticationPrincipal CustomUserPrincipal principal) {
        return ResponseEntity.ok(cartService.getCartTotal(principal.getId()));
    }
}
