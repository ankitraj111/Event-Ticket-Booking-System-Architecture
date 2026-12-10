import threading
from collections import defaultdict


class MetricsRegistry:
    """Thread-safe Prometheus-compatible request metrics collector."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._counts: dict[tuple[str, str, int], int] = defaultdict(int)
        self._duration_sum: dict[tuple[str, str], float] = defaultdict(float)

    def record(self, *, method: str, path: str, status_code: int, duration_seconds: float) -> None:
        with self._lock:
            self._counts[(method, path, status_code)] += 1
            self._duration_sum[(method, path)] += duration_seconds

    def render_prometheus(self) -> str:
        lines = [
            "# HELP http_requests_total Total HTTP requests handled.",
            "# TYPE http_requests_total counter",
        ]
        with self._lock:
            for (method, path, status_code), count in sorted(self._counts.items()):
                lines.append(
                    f'http_requests_total{{method="{method}",path="{path}",'
                    f'status="{status_code}"}} {count}'
                )
            lines.append(
                "# HELP http_request_duration_seconds_sum Total HTTP request duration in seconds."
            )
            lines.append("# TYPE http_request_duration_seconds_sum counter")
            for (method, path), duration in sorted(self._duration_sum.items()):
                lines.append(
                    f'http_request_duration_seconds_sum{{method="{method}",path="{path}"}} '
                    f"{duration:.6f}"
                )
        return "\n".join(lines) + "\n"
