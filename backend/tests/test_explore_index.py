from fastapi.testclient import TestClient

from app.main import app


def test_complete_local_index_has_sourced_search_fields_and_no_live_calls():
    with TestClient(app) as client:
        response = client.get(
            "/api/v1/global/index", headers={"X-Atlas-Data-Mode": "offline"}
        )
        assert response.status_code == 200
        data = response.json()
        rows = data["items"]
        assert len(rows) == 5282 + 1081 + 11
        assert len({r["id"] for r in rows}) == len(rows)
        delhi = next(r for r in rows if r["id"] == "airport:VIDP")
        assert delhi["iata"] == "DEL" and delhi["country"] == "India"
        assert any("Delhi" in p["name"] for p in data["places"])
        cameras = [r for r in rows if r["kind"] == "cameras"]
        assert all(r["latitude"] < 0 and r["country"] == "New Zealand" for r in cameras)
        assert all(
            r["url"].startswith("https://www.geonet.org.nz/volcano/cameras/")
            for r in cameras
        )
        assert all("unverified" in r["availability"] for r in cameras)
        assert all("\u00c2" not in r["detail"] + r["source"] for r in cameras)
        assert all("latitude" not in r for r in data["cameras"])
        assert (
            len([r for r in rows if r["kind"] == "ports" and r.get("country")]) == 642
        )
        assert (
            client.get(
                "/api/v1/global/index", headers={"sec-fetch-site": "cross-site"}
            ).status_code
            == 403
        )
