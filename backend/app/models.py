"""SQLAlchemy ORM models for BriefReady project persistence and revision history."""

import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from app.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Project(Base):
    """Saved project analysis, editable brief, and human approval state."""

    __tablename__ = "projects"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    title = Column(String(200), nullable=False)
    domain_type = Column(String(80), nullable=False, default="general_software")
    original_request = Column(Text, nullable=False)
    updated_request = Column(Text, nullable=True)
    request_sha256 = Column(String(64), nullable=False)
    analysis_mode = Column(String(40), nullable=False, default="deterministic_demo")
    analysis_json = Column(Text, nullable=False)
    brief_json = Column(Text, nullable=False)
    readiness_score = Column(Integer, nullable=False, default=0)
    readiness_status = Column(String(60), nullable=False, default="NOT_READY")
    approval_status = Column(String(60), nullable=False, default="Draft")
    approved_by = Column(String(120), nullable=True)
    approved_at = Column(DateTime(timezone=True), nullable=True)
    approval_notes = Column(Text, nullable=True)
    idempotency_key = Column(String(80), nullable=True, index=True)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False)

    revisions = relationship(
        "ProjectRevision",
        back_populates="project",
        cascade="all, delete-orphan",
        order_by="ProjectRevision.version_number.asc()",
    )


class ProjectRevision(Base):
    """Historical snapshot of a request and analysis for original vs updated comparison."""

    __tablename__ = "project_revisions"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    project_id = Column(String(36), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True)
    version_number = Column(Integer, nullable=False, default=1)
    request_text = Column(Text, nullable=False)
    request_sha256 = Column(String(64), nullable=False)
    readiness_score = Column(Integer, nullable=False, default=0)
    confirmed_count = Column(Integer, nullable=False, default=0)
    unclear_count = Column(Integer, nullable=False, default=0)
    missing_count = Column(Integer, nullable=False, default=0)
    conflicts_count = Column(Integer, nullable=False, default=0)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)

    project = relationship("Project", back_populates="revisions")
