import numpy as np
from dataclasses import dataclass

@dataclass
class InputParams:
    demand: np.ndarray
    capacity: np.ndarray
    volume_prop: np.ndarray
    starting_inventory: np.ndarray
    gamma: float = 2.0
    M: int = 1000
    min_pallets: float = 2.0

@dataclass
class ISRModelOutput:
    """Rows: Chicken_Tenders, Boba, Tea, Syrup, Rice; columns: model times.

    Orders have shape (5, 16); inventory has shape (5, 17).
    """

    orders: np.ndarray
    inventory: np.ndarray
    status: str
    objective: float

    @property
    def order_times(self) -> np.ndarray:
        return np.flatnonzero(self.orders.any(axis=0))

    @property
    def num_orders(self) -> int:
        return len(self.order_times)

    @property
    def total_ordered(self) -> np.ndarray:
        return self.orders.sum(axis=1)

    @property
    def final_inventory(self) -> np.ndarray:
        return self.inventory[:, -1]

    def get_week_cost(self, unit_prices: np.ndarray) -> np.ndarray:
        """Purchase cost at each order time, given one unit price per item."""
        return np.asarray(unit_prices).reshape(-1) @ self.orders
