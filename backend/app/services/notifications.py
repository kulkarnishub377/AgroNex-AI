from ..models import Notification


def notification_out(n: Notification) -> dict:
    return {"id": n.id, "title": n.title, "body": n.body, "read": n.read,
            "createdAt": n.created_at.isoformat() if n.created_at else None}
