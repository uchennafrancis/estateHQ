import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from ..models import AuditLog, User

ROLE_LABELS = {
    "manager": "Property Manager",
    "officer": "Tenancy Officer",
    "owner": "100-Yr Unit Owner",
    "tenant_lease": "Tenant",
    "tenant_sublet": "Sub-Tenant",
}


def record(
    db: AsyncSession, actor: User | None, action: str, property_id: uuid.UUID | None = None
) -> None:
    """Add an audit entry to the caller's transaction, so it commits or rolls back with it."""
    label = f"{actor.full_name[:140]} ({ROLE_LABELS[actor.role]})" if actor else "System"
    db.add(
        AuditLog(
            actor_id=actor.id if actor else None,
            actor_label=label,
            action=action,
            property_id=property_id,
        )
    )
