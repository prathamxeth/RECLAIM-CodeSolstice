import sys
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.core.database import SessionLocal  # noqa: E402
from app.services.situation_service import ensure_demo_seed_data, list_situations  # noqa: E402


def main() -> None:
    """Seed the demo account and sample laptop-crash & job-loss situations."""
    db = SessionLocal()
    try:
        demo_user = ensure_demo_seed_data(db)
        situations = list_situations(db, demo_user)
        print(f"Demo user ready: {demo_user.email} (id={demo_user.id})")
        for item in situations:
            print(f" - [{item.scenario}] {item.title} (status={item.status}, id={item.id})")
    finally:
        db.close()


if __name__ == "__main__":
    main()
