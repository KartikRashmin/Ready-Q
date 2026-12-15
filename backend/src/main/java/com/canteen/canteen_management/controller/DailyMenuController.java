package com.canteen.canteen_management.controller;

import com.canteen.canteen_management.dto.DailyMenuCreateRequest;
import com.canteen.canteen_management.dto.DailyMenuItemRequest;
import com.canteen.canteen_management.dto.DailyMenuResponse;
import com.canteen.canteen_management.service.DailyMenuService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;

@RestController
@RequestMapping("/api/admin/daily-menus")
@RequiredArgsConstructor
public class DailyMenuController {

    private final DailyMenuService dailyMenuService;

    @PostMapping
    public ResponseEntity<DailyMenuResponse> createOrFetch(@Valid @RequestBody DailyMenuCreateRequest request) {
        return ResponseEntity.ok(dailyMenuService.createOrFetch(request.getMenuDate()));
    }

    @GetMapping("/{date}")
    public ResponseEntity<DailyMenuResponse> getByDate(
            @PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return ResponseEntity.ok(dailyMenuService.getByDate(date));
    }

    @PostMapping("/{date}/items")
    public ResponseEntity<DailyMenuResponse> addItem(
            @PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
            @Valid @RequestBody DailyMenuItemRequest request) {
        return ResponseEntity.ok(dailyMenuService.addItem(date, request));
    }

    @PatchMapping("/{date}/items/{menuItemId}")
    public ResponseEntity<DailyMenuResponse> updateItem(
            @PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
            @PathVariable Long menuItemId,
            @Valid @RequestBody DailyMenuItemRequest request) {
        return ResponseEntity.ok(dailyMenuService.updateItem(date, menuItemId, request));
    }

    @DeleteMapping("/{date}/items/{menuItemId}")
    public ResponseEntity<DailyMenuResponse> removeItem(
            @PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
            @PathVariable Long menuItemId) {
        return ResponseEntity.ok(dailyMenuService.removeItem(date, menuItemId));
    }

    @PostMapping("/{date}/publish")
    public ResponseEntity<DailyMenuResponse> publish(
            @PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return ResponseEntity.ok(dailyMenuService.publish(date));
    }

    @PostMapping("/{date}/unpublish")
    public ResponseEntity<DailyMenuResponse> unpublish(
            @PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return ResponseEntity.ok(dailyMenuService.unpublish(date));
    }
}
