package com.canteen.canteen_management.service;

import com.canteen.canteen_management.dto.DailyMenuItemRequest;
import com.canteen.canteen_management.dto.DailyMenuResponse;
import com.canteen.canteen_management.dto.TodayMenuItemResponse;
import com.canteen.canteen_management.dto.TodayMenuResponse;
import com.canteen.canteen_management.entity.DailyMenu;
import com.canteen.canteen_management.entity.DailyMenuItem;
import com.canteen.canteen_management.entity.MenuItem;
import com.canteen.canteen_management.exception.BadRequestException;
import com.canteen.canteen_management.exception.ResourceNotFoundException;
import com.canteen.canteen_management.repository.DailyMenuItemRepository;
import com.canteen.canteen_management.repository.DailyMenuRepository;
import com.canteen.canteen_management.repository.MenuItemRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

@Service
@RequiredArgsConstructor
public class DailyMenuService {

    private final DailyMenuRepository dailyMenuRepository;
    private final DailyMenuItemRepository dailyMenuItemRepository;
    private final MenuItemRepository menuItemRepository;

    private DailyMenu getMenuOr404(LocalDate date) {
        return dailyMenuRepository.findByMenuDate(date)
                .orElseThrow(() -> new ResourceNotFoundException("Daily menu not found for date: " + date));
    }

    private DailyMenuResponse toResponse(DailyMenu menu) {
        List<DailyMenuItem> items = dailyMenuItemRepository.findByDailyMenuIdOrderByMenuItemIdAsc(menu.getId());
        return DailyMenuResponse.from(menu, items);
    }

    // Create-or-fetch: returns the existing menu for the date if one already exists.
    @Transactional
    public DailyMenuResponse createOrFetch(LocalDate menuDate) {
        if (menuDate.isBefore(LocalDate.now())) {
            throw new BadRequestException("Cannot create a daily menu for a past date: " + menuDate);
        }
        DailyMenu menu = dailyMenuRepository.findByMenuDate(menuDate)
                .orElseGet(() -> dailyMenuRepository.save(DailyMenu.builder()
                        .menuDate(menuDate)
                        .status(DailyMenu.Status.DRAFT)
                        .build()));
        return toResponse(menu);
    }

    @Transactional(readOnly = true)
    public DailyMenuResponse getByDate(LocalDate date) {
        return toResponse(getMenuOr404(date));
    }

    // Upsert on the (daily_menu_id, menu_item_id) unique pair.
    @Transactional
    public DailyMenuResponse addItem(LocalDate date, DailyMenuItemRequest request) {
        DailyMenu menu = getMenuOr404(date);
        MenuItem menuItem = menuItemRepository.findById(request.getMenuItemId())
                .orElseThrow(() -> new ResourceNotFoundException("Menu item not found"));

        DailyMenuItem item = dailyMenuItemRepository
                .findByDailyMenuIdAndMenuItemId(menu.getId(), menuItem.getId())
                .orElseGet(() -> DailyMenuItem.builder()
                        .dailyMenu(menu)
                        .menuItem(menuItem)
                        .stockQuantity(request.getStockQuantity())
                        .available(request.getAvailable() != null ? request.getAvailable() : true)
                        .build());

        item.setStockQuantity(request.getStockQuantity());
        if (request.getAvailable() != null) {
            item.setAvailable(request.getAvailable());
        }
        dailyMenuItemRepository.save(item);
        return toResponse(menu);
    }

    @Transactional
    public DailyMenuResponse updateItem(LocalDate date, Long menuItemId, DailyMenuItemRequest request) {
        DailyMenu menu = getMenuOr404(date);
        DailyMenuItem item = dailyMenuItemRepository
                .findByDailyMenuIdAndMenuItemId(menu.getId(), menuItemId)
                .orElseThrow(() -> new ResourceNotFoundException("Daily menu item not found"));

        item.setStockQuantity(request.getStockQuantity());
        if (request.getAvailable() != null) {
            item.setAvailable(request.getAvailable());
        }
        dailyMenuItemRepository.save(item);
        return toResponse(menu);
    }

    @Transactional
    public DailyMenuResponse removeItem(LocalDate date, Long menuItemId) {
        DailyMenu menu = getMenuOr404(date);
        DailyMenuItem item = dailyMenuItemRepository
                .findByDailyMenuIdAndMenuItemId(menu.getId(), menuItemId)
                .orElseThrow(() -> new ResourceNotFoundException("Daily menu item not found"));
        dailyMenuItemRepository.delete(item);
        return toResponse(menu);
    }

    @Transactional
    public DailyMenuResponse publish(LocalDate date) {
        DailyMenu menu = getMenuOr404(date);
        if (dailyMenuItemRepository.countByDailyMenuId(menu.getId()) == 0) {
            throw new BadRequestException("Cannot publish an empty daily menu");
        }
        if (menu.getStatus() != DailyMenu.Status.PUBLISHED) {
            menu.setStatus(DailyMenu.Status.PUBLISHED);
            menu.setPublishedAt(LocalDateTime.now());
            dailyMenuRepository.save(menu);
        }
        return toResponse(menu);
    }

    @Transactional
    public DailyMenuResponse unpublish(LocalDate date) {
        DailyMenu menu = getMenuOr404(date);
        if (menu.getStatus() == DailyMenu.Status.PUBLISHED) {
            menu.setStatus(DailyMenu.Status.DRAFT);
            menu.setPublishedAt(null);
            dailyMenuRepository.save(menu);
        }
        return toResponse(menu);
    }

    @Transactional(readOnly = true)
    public TodayMenuResponse getTodayMenu() {
        LocalDate today = LocalDate.now();
        return dailyMenuRepository.findByMenuDate(today)
                .filter(menu -> menu.getStatus() == DailyMenu.Status.PUBLISHED)
                .map(menu -> new TodayMenuResponse(today, true,
                        dailyMenuItemRepository.findByDailyMenuIdOrderByMenuItemIdAsc(menu.getId())
                                .stream().map(TodayMenuItemResponse::from).toList()))
                .orElseGet(() -> new TodayMenuResponse(today, false, List.of()));
    }
}
