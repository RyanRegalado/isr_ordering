# ISR Ordering

Run `python server.py` and open http://localhost:8000. The example values are illustrative. This repository provides the UI and API contract for the team's solver.

## Model integration

- `GET /api/meta` returns `{"modelReady":false,"schemaVersion":2}`. Change availability when the solver is connected.
- `POST /api/solve` accepts JSON with `version: 2`, `weeks`, `minimum` (pallets), `gamma`, and `items`. Each item has `name`, `capacity`, `volume` (pallets per unit), `initial`, and a `demand` array of 17 values. Quantities use the same units per item. The weeks array is [0, 1, ..., 16]. Demand arrays follow those indices. The minimum is fixed at 2.
- Currently the endpoint returns HTTP 501 with a `message`. The solver should return HTTP 200 with `status` (`optimal`, `feasible`, or `infeasible`) and a human-readable `message`. For solutions, include `items` in request order with `name`, `orders`, and `inventory` arrays of 17 values, indexed by weeks 0–16. Return an error `message` for invalid requests.

Render uses the Python web service in `render.yaml`, following the hosting pattern used by Baja Rank Lab.

`demand[0]` is fixed at zero. The UI displays Weeks 1–16 and normalizes Week 0 when loading saved or imported inputs.

Replace `solve = None` in server.py with `from solver import solve`. The callable receives the validated request dictionary and returns a dictionary matching the response above. Inputs outside the contract return 400. Invalid solver output returns 500. Set Render's build command to install your solver dependencies when needed.

Saved JSON keeps blanks as null. The browser fills them before submission using the previous three available weeks, including earlier forecasts and excluding Week 0. It rounds estimates to two decimals and requires Week 1 for all five items. The API receives numeric demand for all 17 indices. Inventory is measured before that week's demand, with inventory[0] equal to starting stock.
