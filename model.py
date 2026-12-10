import pulp
import numpy as np
from classes import InputParams, ISRModelOutput

# Sets

def run_model(params: InputParams) -> ISRModelOutput:

    ITEMS = ["Chicken_Tenders", "Boba", "Tea", "Syrup", "Rice"]
    item_idx = {item: i for i, item in enumerate(ITEMS)}

    TIMES = range(16)
    INV_TIMES = range(17)

    # Input Parameters

    prob = pulp.LpProblem(name="isr_model", sense=pulp.LpMinimize)

    # Decision Variables

    order_pairs = [(i, t) for i in ITEMS for t in TIMES]
    inv_pairs = [(i, t) for i in ITEMS for t in INV_TIMES]

    orders = pulp.LpVariable.dicts("order", order_pairs, lowBound=0, cat=pulp.LpInteger)
    aux = pulp.LpVariable.dicts("aux", TIMES, cat=pulp.LpBinary)
    inventory = pulp.LpVariable.dicts("inventory", inv_pairs, lowBound=0, cat=pulp.LpContinuous)

    # Objective Function

    aux_vars = [aux[t] for t in TIMES]
    final_inventory = [inventory[item, 16] for item in ITEMS]

    prob += pulp.lpSum(aux_vars) + params.gamma * pulp.lpSum(final_inventory)

    # 1 & 2. Big-M Constraints

    for t in TIMES:
        order_t = [orders[item, t] for item in ITEMS]
        prob += pulp.lpSum(order_t) <= params.M * aux[t]
        prob += pulp.lpSum(order_t) >= aux[t]

    # 3. Inventory Relationship with Ordering and Demand

    for t in INV_TIMES:
        for item in ITEMS:

            # Establish Starting Inventory
            if t == 0:
                prob += inventory[item, t] == params.starting_inventory[item_idx[item], 0]
                continue

            prob += inventory[item, t] == inventory[item, t-1] + orders[item, t-1] - params.demand[item_idx[item], t-1]

    # 4. Demand is Met with Current Inventory

    for t in TIMES:
        for item in ITEMS:
            prob += inventory[item, t] >= params.demand[item_idx[item], t]

    # 5. Inventory is Within Allotted Capacity

    for t in INV_TIMES:
        for item in ITEMS:
            prob += inventory[item, t] <= params.capacity[item_idx[item], 0]

    # 6. Minimum Pallet Requirement

    for t in TIMES:
        order_volume = [orders[item, t] * params.volume_prop[item_idx[item], 0] for item in ITEMS]
        prob += pulp.lpSum(order_volume) >= params.min_pallets * aux[t]

    # Solve Model


    prob.solve(pulp.PULP_CBC_CMD(msg=False))
    status = pulp.LpStatus[prob.status]
    if prob.status != pulp.LpStatusOptimal:
        raise RuntimeError(f"ISR model did not solve to optimality: {status}")

    return ISRModelOutput(
        orders=np.rint([[orders[item, t].value() for t in TIMES] for item in ITEMS]).astype(int),
        inventory=np.array([[inventory[item, t].value() for t in INV_TIMES] for item in ITEMS]),
        status=status,
        objective=float(pulp.value(prob.objective)),
    )
