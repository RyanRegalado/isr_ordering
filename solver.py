"""Translate website weeks to and from the Python model's time indices."""

import numpy as np
from classes import InputParams
from model import run_model


def solve(data):
    rows = data["items"]
    params = InputParams(
        demand=np.array([item["demand"][1:] for item in rows], dtype=float),
        capacity=np.array([[item["capacity"]] for item in rows]),
        volume_prop=np.array([[item["volume"]] for item in rows]),
        starting_inventory=np.array([[item["initial"]] for item in rows]),
        gamma=data["gamma"],
        M=data.get("M", 1000),
        min_pallets=data["minimum"],
    )
    try:
        result = run_model(params)
    except RuntimeError as error:
        if str(error) != "ISR model did not solve to optimality: Infeasible":
            raise
        return {
            "status": "infeasible",
            "message": "No feasible plan. Check starting stock against Week 1 demand, storage capacities, the order limit, and minimum pallets.",
        }

    pallets = (result.orders * params.volume_prop).sum(axis=0)
    return {
        "status": result.status.lower(),
        "message": "Plan ready. Orders arrive the week after placement; starting stock must cover Week 1.",
        "objective": result.objective,
        "num_orders": result.num_orders,
        "order_weeks": (result.order_times + 1).tolist(),
        "pallets": [0, *pallets.tolist()],
        "total_pallets": float(pallets.sum()),
        "items": [
            {
                "name": item["name"],
                "orders": [0, *result.orders[i].tolist()],
                # Week 0 is starting stock; Weeks 1-16 are before demand.
                "inventory": [float(params.starting_inventory[i, 0]), *result.inventory[i, :-1].tolist()],
                "total_ordered": int(result.total_ordered[i]),
                "final_inventory": float(result.final_inventory[i]),
            }
            for i, item in enumerate(rows)
        ],
    }
