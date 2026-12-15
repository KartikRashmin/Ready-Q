package com.canteen.canteen_management.entity;

import jakarta.persistence.*;
import lombok.*;

@Entity
@Table(name = "daily_menu_items",
        uniqueConstraints = @UniqueConstraint(columnNames = {"daily_menu_id", "menu_item_id"}))
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class DailyMenuItem {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "daily_menu_id", nullable = false)
    private DailyMenu dailyMenu;

    @ManyToOne
    @JoinColumn(name = "menu_item_id", nullable = false)
    private MenuItem menuItem;

    @Column(name = "stock_quantity", nullable = false)
    private Integer stockQuantity;

    @Builder.Default
    @Column(name = "is_available", nullable = false)
    private Boolean available = true;
}
