package com.canteen.canteen_management.controller;

import com.canteen.canteen_management.config.CustomUserPrincipal;
import com.canteen.canteen_management.dto.CartItemDto;
import com.canteen.canteen_management.service.CartService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.List;

@RestController
@RequestMapping("/api/student/cart")
@RequiredArgsConstructor
public class CartController {

    private final CartService cartService;

    @GetMapping
    public ResponseEntity<List<CartItemDto>> getCart(
            @AuthenticationPrincipal CustomUserPrincipal principal) {
        return ResponseEntity.ok(cartService.getCart(principal.getId()));
    }

    @PostMapping("/add")
    public ResponseEntity<List<CartItemDto>> addToCart(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @Valid @RequestBody CartItemDto dto) {
        return ResponseEntity.ok(cartService.addToCart(principal.getId(), dto));
    }

    @PutMapping("/update/{menuItemId}")
    public ResponseEntity<List<CartItemDto>> updateItem(
            @AuthenticationPrincipal CustomUserPrincipal principal,
            @PathVariable Long menuItemId,
            @RequestParam Integer quantity) {
        return ResponseEntity.ok(cartService.updateCartItem(
                principal.getId(), menuItemId, quantity));
    }

    @DeleteMapping("/clear")
    public ResponseEntity<Void> clearCart(
            @AuthenticationPrincipal CustomUserPrincipal principal) {
        cartService.clearCart(principal.getId());
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/total")
    public ResponseEntity<BigDecimal> getTotal(
            @AuthenticationPrincipal CustomUserPrincipal principal) {
        return ResponseEntity.ok(cartService.getCartTotal(principal.getId()));
    }
}
