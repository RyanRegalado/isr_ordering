import copy
import json
import threading
import unittest
from http.server import ThreadingHTTPServer
from unittest.mock import patch
from urllib.error import HTTPError
from urllib.request import Request, urlopen

import numpy as np
from server import Handler, ITEMS, valid
from solver import solve


def scenario():
    return {
        "version": 2, "weeks": list(range(17)), "gamma": 0.01,
        "minimum": 2, "M": 1000,
        "items": [
            {"name": name, "capacity": 30, "initial": 1,
             "volume": 0.5, "demand": [0] + [1] * 16}
            for name in ITEMS
        ],
    }


class SolverTests(unittest.TestCase):
    def test_constructs_params_with_all_sixteen_weeks(self):
        data = scenario()
        data.update(gamma=0.4, minimum=3, M=120)
        data["items"][0]["demand"][16] = 17
        with patch("solver.run_model", side_effect=RuntimeError("stop")) as run:
            with self.assertRaisesRegex(RuntimeError, "stop"):
                solve(data)
        params = run.call_args.args[0]
        np.testing.assert_array_equal(params.demand, [item["demand"][1:] for item in data["items"]])
        for field in ("capacity", "volume_prop", "starting_inventory"):
            self.assertEqual(getattr(params, field).shape, (5, 1))
        self.assertEqual((params.gamma, params.min_pallets, params.M), (0.4, 3, 120))

    def test_real_solve_preserves_inventory_and_order_timing(self):
        data = scenario()
        result = solve(data)
        self.assertTrue(valid(result, output=True))
        self.assertEqual(result["status"], "optimal")
        active = [t for t in range(1, 17) if any(item["orders"][t] for item in result["items"])]
        self.assertEqual(result["order_weeks"], active)
        self.assertEqual(result["num_orders"], len(active))
        for source, item in zip(data["items"], result["items"]):
            self.assertEqual(item["inventory"][:2], [source["initial"]] * 2)
            for t in range(1, 17):
                self.assertGreaterEqual(item["inventory"][t] + 1e-7, source["demand"][t])
                remaining = item["inventory"][t] + item["orders"][t] - source["demand"][t]
                following = item["inventory"][t + 1] if t < 16 else item["final_inventory"]
                self.assertAlmostEqual(remaining, following)
            self.assertEqual(item["total_ordered"], sum(item["orders"]))
        for t in active:
            self.assertGreaterEqual(result["pallets"][t] + 1e-7, data["minimum"])
            self.assertLessEqual(sum(item["orders"][t] for item in result["items"]), data["M"])
        self.assertAlmostEqual(result["objective"], len(active) + data["gamma"] * sum(item["final_inventory"] for item in result["items"]))
        json.dumps(result, allow_nan=False)

    def test_zero_demand_and_infeasibility(self):
        data = scenario()
        for item in data["items"]:
            item.update(initial=0, demand=[0] * 17)
        result = solve(data)
        self.assertEqual(result["num_orders"], 0)
        self.assertEqual(result["order_weeks"], [])
        data["items"][0]["demand"][1] = 1
        result = solve(data)
        self.assertEqual(result["status"], "infeasible")
        self.assertTrue(valid(result, output=True))

    def test_invalid_settings_and_legacy_saved_inputs(self):
        data = scenario()
        del data["M"]
        self.assertTrue(valid(data))
        for field, value in [("M", 0), ("M", 1.5), ("M", True), ("minimum", -1), ("gamma", float("nan"))]:
            bad = copy.deepcopy(data)
            bad[field] = value
            self.assertFalse(valid(bad))

    def test_http_endpoint_runs_model_and_rejects_bad_input(self):
        server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        url = f"http://127.0.0.1:{server.server_port}"
        try:
            with urlopen(url + "/api/meta") as response:
                self.assertTrue(json.load(response)["modelReady"])
            request = Request(url + "/api/solve", data=json.dumps(scenario()).encode(), headers={"Content-Type": "application/json"})
            with urlopen(request) as response:
                self.assertEqual(json.load(response)["status"], "optimal")
            with self.assertRaises(HTTPError) as error:
                urlopen(Request(url + "/api/solve", data=b"{}"))
            self.assertEqual(error.exception.code, 400)
        finally:
            server.shutdown()
            server.server_close()
            thread.join()


if __name__ == "__main__":
    unittest.main()
