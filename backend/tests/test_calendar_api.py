def _set(client, who, fid, cid, task, status="done"):
    return client.post("/api/calendar/status", headers=who.headers,
                       json={"farmId": fid, "cropPlantingId": cid, "taskId": task, "status": status})


def test_mark_done_and_undo(client, farmer, make_farm):
    fid, cid = make_farm(farmer)
    q = {"farmId": fid, "cropPlantingId": cid}
    cal = client.get("/api/calendar", params=q, headers=farmer.headers).json()["data"]
    assert [s["key"] for s in cal["stages"]] == ["ini", "dev", "mid", "late"] and cal["cropPlantingId"] == cid
    task = next(t["id"] for t in cal["tasks"] if t["status"] == "upcoming")

    def status(data):
        return next(t["status"] for t in data["tasks"] if t["id"] == task)
    assert status(_set(client, farmer, fid, cid, task).json()["data"]) == "done"
    assert _set(client, farmer, fid, cid, task).status_code == 200  # repeating it is harmless
    assert status(client.get("/api/calendar", params=q, headers=farmer.headers).json()["data"]) == "done"
    assert status(_set(client, farmer, fid, cid, task, "open").json()["data"]) == "upcoming"


def test_ownership_and_validation(client, farmer, other, make_farm):
    fid, cid = make_farm(farmer)
    assert client.get("/api/calendar", params={"farmId": fid}).status_code == 401
    assert client.get("/api/calendar", params={"farmId": fid}, headers=other.headers).status_code == 404
    assert _set(client, other, fid, cid, "tomato:basal_fert").status_code == 404
    assert _set(client, farmer, fid, cid, "tomato:nope").status_code == 404
    assert _set(client, farmer, fid, cid, "tomato:basal_fert", "maybe").status_code == 422


def test_deleting_the_crop_or_farm_removes_done_tasks(client, farmer, make_farm, db_session_factory):
    from app.models import CalendarDone
    for path in ("/api/farms/{f}/crops/{c}", "/api/farms/{f}"):
        fid, cid = make_farm(farmer)
        assert _set(client, farmer, fid, cid, "tomato:basal_fert").status_code == 200
        assert client.delete(path.format(f=fid, c=cid), headers=farmer.headers).status_code == 200
        with db_session_factory() as db:
            assert db.query(CalendarDone).count() == 0
