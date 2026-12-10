from app.main import check_database_ready, create_app
from fastapi.testclient import TestClient


def test_ready_endpoint_returns_200_when_db_ok_and_503_when_unavailable() -> None:
    app = create_app()
    app.dependency_overrides[check_database_ready] = lambda: True
    client = TestClient(app)

    ok_resp = client.get("/ready")
    assert ok_resp.status_code == 200
    assert ok_resp.json() == {"status": "ready"}

    app.dependency_overrides[check_database_ready] = lambda: False
    fail_resp = client.get("/ready")
    assert fail_resp.status_code == 503
    assert fail_resp.json()["error"]["code"] == "SERVICE_UNAVAILABLE"


def test_metrics_endpoint_exposes_prometheus_request_counters() -> None:
    app = create_app()
    client = TestClient(app)

    assert client.get("/health").status_code == 200
    metrics_resp = client.get("/metrics")

    assert metrics_resp.status_code == 200
    assert "text/plain" in metrics_resp.headers["content-type"]
    body = metrics_resp.text
    assert "http_requests_total" in body
    assert "http_request_duration_seconds_sum" in body
