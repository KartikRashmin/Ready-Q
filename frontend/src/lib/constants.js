// Mirrors backend Day 1-3 contract: Order.OrderStatus / PaymentStatus / PaymentMethod enums.

export const ORDER_STATUSES = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "READY",
  "COLLECTED",
];

export const ALL_ORDER_STATUSES = [...ORDER_STATUSES, "CANCELLED"];

export const STATUS_LABELS = {
  PLACED: "Placed",
  ACCEPTED: "Accepted",
  PREPARING: "Preparing",
  READY: "Ready",
  COLLECTED: "Collected",
  CANCELLED: "Cancelled",
};

export const PAYMENT_METHODS = ["CASH", "UPI", "CARD"];

export const PAYMENT_METHOD_LABELS = {
  CASH: "Cash at counter",
  UPI: "UPI",
  CARD: "Card",
};

export const LOW_STOCK_THRESHOLD = 5;
