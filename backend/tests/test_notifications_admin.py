def test_notifications_auth_required(client):
    assert client.get("/api/notifications").status_code == 401
    assert client.post("/api/notifications/read-all").status_code == 401


def test_list_patch_read_all_scoped(client, farmer, other, make_notification):
    a1, a2 = make_notification(farmer, "A1"), make_notification(farmer, "A2")
    b1 = make_notification(other, "B1")
    r = client.get("/api/notifications", headers=farmer.headers).json()["data"]
    assert sorted(n["title"] for n in r) == ["A1", "A2"] and not any(n["read"] for n in r)
    assert client.patch(f"/api/notifications/{b1}", json={"read": True}, headers=farmer.headers).status_code == 404
    assert client.patch("/api/notifications/zzz", json={"read": True}, headers=farmer.headers).status_code == 404
    p = client.patch(f"/api/notifications/{a1}", json={"read": True}, headers=farmer.headers)
    assert p.status_code == 200 and p.json()["data"]["read"] is True
    ra = client.post("/api/notifications/read-all", headers=farmer.headers)
    assert ra.json()["data"]["updated"] == 1
    assert all(n["read"] for n in client.get("/api/notifications", headers=farmer.headers).json()["data"])
    # other user's notification untouched
    assert client.get("/api/notifications", headers=other.headers).json()["data"][0]["read"] is False


def test_admin_requires_admin(client, farmer, admin):
    assert client.get("/api/admin/stats").status_code == 401
    assert client.get("/api/admin/stats", headers=farmer.headers).status_code == 403
    assert client.get("/api/admin/users", headers=farmer.headers).status_code == 403


def test_admin_stats_and_users(client, farmer, admin, make_farm):
    make_farm(farmer, crop="tomato")
    s = client.get("/api/admin/stats", headers=admin.headers).json()["data"]
    assert s["users"] == 2 and s["farms"] == 1 and s["crops"] == 1
    assert s["languages"] == {"en": 2} and s["sampleOnly"] is False
    assert s["cropsByArea"][0]["cropKey"] == "tomato" and s["predictionsByDay"] == [] and s["topDiseases"] == []
    u = client.get("/api/admin/users", headers=admin.headers).json()["data"]
    assert len(u) == 2 and "password_hash" not in u[0] and "passwordHash" not in u[0]
