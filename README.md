# ISR Ordering

Install dependencies with `python -m pip install -r requirements.txt`, start `python server.py`, and open http://localhost:8000.

Enter capacities, starting inventory, pallet fractions, weekly demand, final inventory weight, minimum pallets, and maximum combined units per order. Click **Run model**. Example values are illustrative. The results show the order count, placement/arrival weeks, item quantities, pallet totals, objective value, ending inventory, and weekly inventory.

Orders arrive one week after placement, so starting stock must cover Week 1 demand. Inventory is shown before each week's demand; ending inventory is after Week 16 demand. The objective is `order count + gamma * ending inventory`.

Browser saves and JSON import/export preserve blanks. Before submission, the browser fills blank demand using up to three preceding weeks, including earlier forecasts, rounded to two decimals. Week 1 demand is required for every item.

## Model integration

`GET /api/meta` reports model availability. `POST /api/solve` accepts `version: 2`, `weeks: [0, ..., 16]`, `gamma`, `minimum` (pallets), `M` (maximum units per order; default 1000), and five `items` in this order: Chicken Tenders, Boba, Tea, Syrup, Rice. Each item supplies `name`, `capacity`, `initial`, `volume` (pallets per unit), and 17 numeric `demand` entries. Demand at Week 0 is always zero.

`solver.py` constructs `InputParams`: demand has shape `(5, 16)` using Weeks 1-16; capacity, volume proportion, and starting inventory have shape `(5, 1)`. It calls `run_model(params)` and translates the `ISRModelOutput` into JSON.

The response includes `status`, `message`, `num_orders`, `order_weeks` (1-based), `objective`, `pallets`, `total_pallets`, and `items`. Item outputs include 17-entry `orders` and `inventory` arrays plus `total_ordered` and `final_inventory`. Index 0 is a placeholder: orders are zero and inventory equals starting stock. Inventory indices 1-16 are stock before demand in the corresponding week. Infeasible results have a message and no items. Invalid inputs return HTTP 400; solver failures return HTTP 500. Editing inputs clears the previous plan.

Render installs `requirements.txt` and starts `server.py`. Run integration checks with `python -m unittest discover -s tests`.
