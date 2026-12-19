package com.canteen.canteen_management.dto;

import com.canteen.canteen_management.entity.DailyMenu;
import com.canteen.canteen_management.entity.DailyMenuItem;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

public record DailyMenuResponse(
        Long id,
        LocalDate menuDate,
        String status,
        boolean published,
        LocalDateTime publishedAt,
        List<DailyMenuItemResponse> items) {

    public static DailyMenuResponse from(DailyMenu menu, List<DailyMenuItem> items) {
        return new DailyMenuResponse(
                menu.getId(),
                menu.getMenuDate(),
                menu.getStatus().name(),
                menu.getStatus() == DailyMenu.Status.PUBLISHED,
                menu.getPublishedAt(),
                items.stream().map(DailyMenuItemResponse::from).toList());
    }
}
