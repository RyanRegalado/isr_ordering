from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import json
import os
import math
from solver import solve

ITEMS = ["Chicken Tenders", "Boba", "Tea", "Syrup", "Rice"]
ROOT = Path(__file__).parent
STATIC = ROOT / "public" if (ROOT / "public/index.html").is_file() else ROOT

def quantity(x):
    return type(x) in (int, float) and math.isfinite(x) and x >= 0


def series(values):
    return isinstance(values, list) and len(values) == 17 and all(map(quantity, values))


def valid(data, output=False):
    if not isinstance(data, dict):
        return False
    if output:
        if not isinstance(data.get("message"), str):
            return False
        if data.get("status") == "infeasible":
            return not data.get("items")
        if data.get("status") not in ("optimal", "feasible"):
            return False
        if not (quantity(data.get("objective")) and quantity(data.get("total_pallets"))
                and type(data.get("num_orders")) is int and 0 <= data["num_orders"] <= 16
                and isinstance(data.get("order_weeks"), list)
                and all(type(t) is int and 1 <= t <= 16 for t in data["order_weeks"])
                and len(data["order_weeks"]) == data["num_orders"]
                and series(data.get("pallets"))):
            return False
    elif (data.get("version") != 2 or data.get("weeks") != list(range(17))
          or not quantity(data.get("minimum")) or not quantity(data.get("gamma"))
          or type(data.get("M", 1000)) is not int or data.get("M", 1000) < 1):
        return False
    rows = data.get("items")
    if not isinstance(rows, list) or len(rows) != len(ITEMS):
        return False
    for name, row in zip(ITEMS, rows):
        if not isinstance(row, dict) or row.get("name") != name:
            return False
        if output:
            if not (series(row.get("orders")) and series(row.get("inventory"))
                    and quantity(row.get("total_ordered")) and quantity(row.get("final_inventory"))):
                return False
        elif not (quantity(row.get("capacity")) and quantity(row.get("initial"))
                  and quantity(row.get("volume")) and 0 < row["volume"] <= 1
                  and series(row.get("demand")) and row["demand"][0] == 0):
            return False
    return True


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(STATIC), **kwargs)

    def send_json(self, status, payload):
        body = json.dumps(payload).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def send_head(self):
        if self.path.split("?")[0] not in ("/", "/index.html", "/app.js", "/model.js", "/styles.css"):
            self.send_error(404)
            return None
        return super().send_head()

    def do_GET(self):
        if self.path == "/api/meta":
            self.send_json(200, {"modelReady": callable(solve), "schemaVersion": 2})
        else:
            super().do_GET()

    def do_POST(self):
        if self.path != "/api/solve":
            self.send_error(404)
            return
        self.close_connection = True
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= 65536:
                raise ValueError
            payload = json.loads(self.rfile.read(size))
            if not valid(payload):
                raise ValueError
        except (ValueError, OverflowError, RecursionError):
            return self.send_json(400, {"message": "Invalid inputs. Check the five items, weeks 0-16, and ordering settings."})
        try:
            result = solve(payload)
            if not valid(result, output=True):
                raise ValueError
            json.dumps(result, allow_nan=False)
        except Exception:
            return self.send_json(500, {"message": "Solver failed or returned invalid results."})
        self.send_json(200, result)


if __name__ == "__main__":
    ThreadingHTTPServer(("0.0.0.0", int(os.environ.get("PORT", 8000))), Handler).serve_forever()

