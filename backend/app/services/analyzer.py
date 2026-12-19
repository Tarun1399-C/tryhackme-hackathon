"""Requirement Extraction, Ambiguity Intelligence, Missing Decision & Conflict Detection Engine."""

import json
import logging
import re
from typing import Any, Dict, List, Optional, Tuple
import httpx

from app.config import settings
from app.schemas import AmbiguityItem, ConflictItem, StatementSpan
from app.services.preprocessor import segment_statements

logger = logging.getLogger(__name__)


AMBIGUITY_CATALOG: Dict[str, Dict[str, Any]] = {
    "modern": {
        "reason": "'Modern' is a subjective aesthetic term with no measurable design or technical criteria.",
        "interpretations": [
            "Client may mean dark mode, bold typography, and animations.",
            "Developer may assume a modern SPA tech stack (React/Next.js).",
            "Designer may interpret it as minimalist card layouts and clean whitespace.",
        ],
        "question": "When you say 'modern', can you share 2–3 reference websites or describe the visual style you expect?",
    },
    "simple": {
        "reason": "'Simple' can refer to minimal visual design, reduced feature count, or an easy onboarding flow.",
        "interpretations": [
            "Client may mean easy for non-technical users to navigate.",
            "Developer may interpret it as fewer features and no complex backend.",
            "Designer may interpret it as single-page layout with minimal steps.",
        ],
        "question": "Does 'simple' mean keeping the feature scope minimal, or making a feature-rich system easy to use?",
    },
    "fast": {
        "reason": "'Fast' lacks measurable performance targets (page load time, API latency, or delivery speed).",
        "interpretations": [
            "Client may mean the website loads quickly on mobile networks.",
            "Client may mean they want the project delivered quickly.",
            "Developer may need to budget for caching, CDN, or performance SLAs.",
        ],
        "question": "By 'fast', are you referring to page load speed (e.g., under 2 seconds) or a fast project delivery timeline?",
    },
    "asap": {
        "reason": "'ASAP' does not define a concrete launch date, milestone schedule, or acceptance deadline.",
        "interpretations": [
            "Client may expect a working MVP within 1–2 weeks.",
            "Developer may assume a 4–6 week standard sprint schedule.",
        ],
        "question": "What exact calendar date do you need the first version or final launch ready?",
    },
    "soon": {
        "reason": "'Soon' is non-specific and prevents realistic sprint planning or milestone commitment.",
        "interpretations": [
            "Client may expect delivery this month.",
            "Builder cannot commit resources without a specific target date.",
        ],
        "question": "Could you confirm the exact target launch date or deadline?",
    },
    "secure": {
        "reason": "'Secure' does not specify required security controls (authentication, encryption, RBAC, compliance, or backups).",
        "interpretations": [
            "Client may simply mean HTTPS and password login.",
            "Developer may need role-based access control, audit logs, 2FA, or data compliance (GDPR/FERPA/PCI).",
        ],
        "question": "What specific security measures are required (e.g., role-based permissions, 2FA, data encryption, or compliance standards)?",
    },
    "user-friendly": {
        "reason": "'User-friendly' depends on the target audience's technical skill, accessibility needs, and device usage.",
        "interpretations": [
            "Client may mean mobile-friendly with large buttons for non-technical users.",
            "Designer may assume WCAG accessibility compliance and guided onboarding.",
        ],
        "question": "Who are the primary users, and what devices or accessibility requirements should the interface prioritize?",
    },
    "user friendly": {
        "reason": "'User friendly' depends on the target audience's technical skill, accessibility needs, and device usage.",
        "interpretations": [
            "Client may mean mobile-friendly with clear navigation.",
            "Designer may assume guided workflows and accessibility support.",
        ],
        "question": "Who are the primary users, and are there specific usability or accessibility expectations?",
    },
    "professional": {
        "reason": "'Professional' is subjective and gives no concrete brand, copywriting, or visual specification.",
        "interpretations": [
            "Client may expect custom branding, logo, and polished copywriting included.",
            "Developer may assume client provides brand assets and text content.",
        ],
        "question": "What defines a 'professional' look for your brand, and will you provide existing brand guidelines and copy?",
    },
    "scalable": {
        "reason": "'Scalable' has major cost and architecture implications depending on expected traffic and data volume.",
        "interpretations": [
            "Client may mean able to add more pages or products later.",
            "Developer may interpret it as distributed cloud architecture supporting thousands of concurrent users.",
        ],
        "question": "How many concurrent users, records, or products do you expect at launch and in 12 months?",
    },
    "intuitive": {
        "reason": "'Intuitive' is subjective without defined user journeys or wireframes.",
        "interpretations": [
            "Client expects zero training needed for staff or customers.",
            "Builder may need UX prototyping and usability testing before coding.",
        ],
        "question": "Which user workflows feel most important to streamline so users need minimal training?",
    },
    "seamless": {
        "reason": "'Seamless' often hides complex third-party sync or single-sign-on integration requirements.",
        "interpretations": [
            "Client may expect automatic real-time syncing with external tools.",
            "Developer may implement manual CSV import/export unless real-time APIs are specified.",
        ],
        "question": "Where you mention 'seamless', which systems need automatic real-time data synchronization?",
    },
    "clean": {
        "reason": "'Clean' is a subjective visual term that can mean minimalist layout or sparse data density.",
        "interpretations": [
            "Designer may reduce visible controls to keep screens minimal.",
            "Client may still expect dense operational data presented neatly.",
        ],
        "question": "What visual layout or reference examples reflect the 'clean' interface you have in mind?",
    },
    "flexible": {
        "reason": "'Flexible' can imply configurable workflows, custom fields, or CMS editing without code.",
        "interpretations": [
            "Client may expect to edit layouts, forms, or rules themselves from an admin panel.",
            "Developer may hardcode current rules unless configurability is scoped.",
        ],
        "question": "Which parts of the system do you need to configure or edit yourselves after launch?",
    },
    "robust": {
        "reason": "'Robust' does not define uptime SLAs, error recovery, automated testing, or edge-case handling.",
        "interpretations": [
            "Client may mean bug-free and reliable under daily use.",
            "Developer may need automated test suites, monitoring, and failover backups.",
        ],
        "question": "Are there specific uptime, backup, or automated testing expectations for reliability?",
    },
    "etc": {
        "reason": "'Etc.' leaves scope open-ended and creates high risk of unbudgeted feature creep.",
        "interpretations": [
            "Client may assume additional unstated features are included.",
            "Developer only budgets for the items explicitly named before 'etc.'.",
        ],
        "question": "You used 'etc.'—can you list every exact item or feature expected in this first release?",
    },
    "everything needed": {
        "reason": "'Everything needed' is an unbounded scope phrase that leaves deliverables undefined.",
        "interpretations": [
            "Client assumes end-to-end hosting, content, SEO, and integrations are all included.",
            "Builder assumes only core software development is included.",
        ],
        "question": "Please list the exact deliverables included so nothing is assumed under 'everything needed'.",
    },
}


DOMAIN_MISSING_DECISIONS: Dict[str, List[Dict[str, Any]]] = {
    "ecommerce": [
        {
            "key": "payment_gateway",
            "keywords": ["stripe", "razorpay", "paypal", "payment gateway", "upi", "cod", "cash on delivery", "credit card", "debit card"],
            "title": "Payment Gateway & Supported Methods",
            "category": "integration",
            "description": "No specific payment provider (e.g., Stripe, Razorpay, PayPal) or supported payment methods (cards, UPI, COD) are confirmed.",
            "impact": ["Checkout Design", "Payment Integration", "Order Confirmation", "Security & Compliance"],
            "priority": "CRITICAL",
            "priority_reason": "Payment provider selection dictates API integration, PCI compliance, transaction fees, and checkout architecture.",
            "question": "Which payment gateway (e.g., Stripe, Razorpay, PayPal) and payment methods (cards, wallets, Cash on Delivery) must be supported?",
        },
        {
            "key": "customer_auth",
            "keywords": ["login", "register", "registration", "sign up", "signup", "guest checkout", "customer account", "authentication", "oauth"],
            "title": "Customer Accounts vs. Guest Checkout",
            "category": "security",
            "description": "The request does not clarify whether shoppers must create accounts or can complete purchases via guest checkout.",
            "impact": ["Registration", "Login Flow", "User Profiles", "Order History", "Database Architecture", "Access Control"],
            "priority": "CRITICAL",
            "priority_reason": "Account vs. guest checkout fundamentally alters database schema, authentication flows, and order tracking.",
            "question": "Do customers need to register and log in to place orders, or should guest checkout also be supported?",
        },
        {
            "key": "delivery_shipping",
            "keywords": ["shiprocket", "fedex", "ups", "dhl", "delhivery", "shipping rate", "delivery partner", "courier"],
            "title": "Delivery Partner & Shipping Rules",
            "category": "integration",
            "description": "Delivery carrier integration, shipping zones, and flat vs. calculated shipping rates are not specified.",
            "impact": ["Order Tracking", "Checkout Shipping Step", "Admin Fulfillment"],
            "priority": "CRITICAL",
            "priority_reason": "Shipping carrier APIs and rate calculation rules directly affect checkout flow, cost, and fulfillment operations.",
            "question": "Which delivery partner or shipping method will you use, and how should shipping fees be calculated?",
        },
        {
            "key": "returns_refunds",
            "keywords": ["return policy", "refund", "cancellation", "exchange"],
            "title": "Return, Cancellation & Refund Workflow",
            "category": "functional",
            "description": "It is unspecified whether customers can request returns, cancellations, or automated refunds through the platform.",
            "impact": ["Order Management", "Payment Integration", "Admin Dashboard"],
            "priority": "IMPORTANT",
            "priority_reason": "Self-service refunds/returns require extra order states and payment gateway refund API hooks.",
            "question": "Should customers be able to cancel orders or request returns/refunds online, and what are the policy rules?",
        },
        {
            "key": "product_content_ownership",
            "keywords": ["product photos", "product data", "csv", "we will provide", "client provides", "copywriting"],
            "title": "Product Catalog Data & Image Ownership",
            "category": "responsibility",
            "description": "Who supplies initial product descriptions, pricing, SKUs, and photography is not confirmed.",
            "impact": ["Launch Timeline", "Admin CMS", "Content Delivery"],
            "priority": "IMPORTANT",
            "priority_reason": "Unclear content ownership frequently delays launch dates when builders wait on client assets.",
            "question": "Will your team provide all product titles, descriptions, prices, and photos, or should data entry be part of our scope?",
        },
        {
            "key": "hosting_maintenance",
            "keywords": ["aws", "vercel", "render", "digitalocean", "shopify", "hosting", "maintenance", "domain"],
            "title": "Hosting Environment & Post-Launch Maintenance",
            "category": "constraint",
            "description": "Hosting provider, domain ownership, and post-launch support/maintenance responsibilities are missing.",
            "impact": ["Deployment Architecture", "Ongoing Cost", "SLA Support"],
            "priority": "IMPORTANT",
            "priority_reason": "Hosting choices affect infrastructure setup, recurring client costs, and deployment pipelines.",
            "question": "Where should the site be hosted, who owns the domain/cloud accounts, and do you need ongoing maintenance after launch?",
        },
    ],
    "college_management": [
        {
            "key": "rbac_roles",
            "keywords": ["role-based", "rbac", "permissions", "hod", "principal", "parent portal", "librarian", "accountant"],
            "title": "Complete User Roles & Access Permissions Matrix",
            "category": "security",
            "description": "Specific permissions across students, faculty, department admins, parents, and finance staff are not fully defined.",
            "impact": ["Access Control", "Authentication", "Admin Portal", "Database Architecture", "Data Privacy"],
            "priority": "CRITICAL",
            "priority_reason": "Role hierarchy and permissions govern every API endpoint, UI view, and sensitive academic record boundary.",
            "question": "Which exact user roles (e.g., Super Admin, Faculty, Student, Parent, Accountant) are needed and what can each role view or edit?",
        },
        {
            "key": "auth_sso",
            "keywords": ["sso", "google workspace", "microsoft 365", "azure ad", "saml", "ldap", "2fa", "mfa", "otp"],
            "title": "Authentication Method & Institutional SSO",
            "category": "security",
            "description": "Login mechanism (email/password, college ID, Google/Microsoft SSO, or 2FA) is not confirmed.",
            "impact": ["Login Flow", "User Provisioning", "Security Compliance"],
            "priority": "CRITICAL",
            "priority_reason": "Integrating institutional SSO or 2FA changes identity architecture and onboarding workflows.",
            "question": "Should users sign in with institutional Google/Microsoft SSO, college ID + password, or two-factor authentication?",
        },
        {
            "key": "academic_rules",
            "keywords": ["cgpa", "gpa", "credit system", "percentage", "biometric", "qr attendance", "grading scale"],
            "title": "Grading Scale & Attendance Calculation Rules",
            "category": "functional",
            "description": "Exact attendance tracking method (manual, QR, biometric) and grading formulas (GPA/CGPA/percentage) are unconfirmed.",
            "impact": ["Attendance Module", "Grading & Transcripts", "Reporting Engine"],
            "priority": "CRITICAL",
            "priority_reason": "Academic calculation logic and hardware/QR integration cannot be guessed without risking compliance errors.",
            "question": "How is attendance captured (faculty roll-call, QR code, biometric) and what grading formula (GPA, CGPA, percentage) is used?",
        },
        {
            "key": "legacy_migration",
            "keywords": ["excel", "csv", "existing database", "legacy", "tally", "erp", "data migration"],
            "title": "Legacy Data Migration & External Integrations",
            "category": "integration",
            "description": "Whether existing student/faculty records must be migrated from spreadsheets or synced with accounting/LMS tools is unknown.",
            "impact": ["Database Migration", "API Integrations", "Timeline"],
            "priority": "IMPORTANT",
            "priority_reason": "Data cleanup and legacy migrations often add significant engineering effort.",
            "question": "Do existing student/faculty records need to be imported from Excel/legacy systems, or integrated with external tools?",
        },
        {
            "key": "hosting_compliance",
            "keywords": ["on-premise", "on premise", "cloud", "aws", "azure", "backup", "ferpa", "gdpr", "audit log"],
            "title": "Data Hosting, Privacy Compliance & Backups",
            "category": "non_functional",
            "description": "On-premise vs. cloud hosting, student data retention, and backup requirements are missing.",
            "impact": ["Deployment Architecture", "Data Privacy", "Backup Strategy"],
            "priority": "CRITICAL",
            "priority_reason": "Educational institutions often mandate specific data residency, on-premise hosting, or audit logging.",
            "question": "Must the system run on campus servers or cloud hosting, and are there specific student data privacy or backup rules?",
        },
        {
            "key": "testing_training",
            "keywords": ["uat", "staff training", "acceptance testing", "documentation", "training"],
            "title": "Acceptance Testing & Staff Training Responsibilities",
            "category": "responsibility",
            "description": "Who conducts user acceptance testing and whether staff onboarding/training is expected is unspecified.",
            "impact": ["QA & Testing", "Launch Timeline", "Project Handover"],
            "priority": "OPTIONAL",
            "priority_reason": "Clarifies handover criteria and whether training sessions are billed inside scope.",
            "question": "Who will verify User Acceptance Testing before launch, and do you need staff training materials included?",
        },
    ],
    "portfolio_website": [
        {
            "key": "cms_updates",
            "keywords": ["cms", "sanity", "strapi", "wordpress", "contentful", "admin panel", "edit myself", "self-edit", "static"],
            "title": "Content Management (CMS) vs. Static Updates",
            "category": "functional",
            "description": "It is unclear whether you need a CMS/admin dashboard to add new projects and blog posts yourself or static pages.",
            "impact": ["Admin CMS", "Backend/Database", "Hosting Architecture", "Cost & Timeline"],
            "priority": "CRITICAL",
            "priority_reason": "A static portfolio vs. a CMS-backed site changes backend complexity, build time, and budget significantly.",
            "question": "Do you need an admin panel/CMS to add and edit portfolio projects yourself, or will content remain mostly static?",
        },
        {
            "key": "content_assets",
            "keywords": ["copywriting", "case studies", "images provided", "brand guide", "logo", "assets ready"],
            "title": "Copywriting, Case Studies & Media Asset Ownership",
            "category": "responsibility",
            "description": "Who writes the bio, project case studies, and supplies high-resolution visuals is not confirmed.",
            "impact": ["Content Readiness", "Launch Timeline", "Design Layout"],
            "priority": "CRITICAL",
            "priority_reason": "Portfolio design and launch schedules depend directly on whether text and imagery are already prepared.",
            "question": "Will you provide all project case studies, bio text, and photos, or do you need copywriting and visual sourcing?",
        },
        {
            "key": "contact_workflow",
            "keywords": ["calendly", "email notification", "smtp", "formspree", "crm", "hubspot", "notion"],
            "title": "Contact Form Delivery & Booking Integration",
            "category": "integration",
            "description": "Where contact form submissions should be sent (email, CRM, database) and whether calendar booking is needed is missing.",
            "impact": ["Contact Page", "Email/API Integration", "Spam Protection"],
            "priority": "IMPORTANT",
            "priority_reason": "Determines whether a backend mail service, spam filter, or scheduling embed is required.",
            "question": "Where should contact form inquiries go (email inbox, Notion/CRM), and do you want a meeting scheduler like Calendly?",
        },
        {
            "key": "domain_hosting",
            "keywords": ["domain", "vercel", "netlify", "cloudflare", "hosting", "seo"],
            "title": "Domain, Hosting & SEO Responsibilities",
            "category": "constraint",
            "description": "Domain ownership, hosting preference, and technical SEO expectations are not specified.",
            "impact": ["Deployment", "SEO & Analytics", "Ongoing Costs"],
            "priority": "IMPORTANT",
            "priority_reason": "Clarifies whether domain setup and analytics tracking are part of deliverables.",
            "question": "Do you already own a domain and hosting account, and do you need Google Analytics or SEO setup included?",
        },
        {
            "key": "mobile_responsive",
            "keywords": ["mobile", "responsive", "tablet", "breakpoint"],
            "title": "Mobile & Tablet Responsiveness Scope",
            "category": "non_functional",
            "description": "Mobile/tablet layout requirements are not explicitly confirmed.",
            "impact": ["UI Layout", "QA Testing", "Design Effort"],
            "priority": "IMPORTANT",
            "priority_reason": "Silence on mobile responsiveness cannot be treated as excluded; must be explicitly agreed.",
            "question": "Should the portfolio be fully optimized for mobile and tablet viewports as well as desktop?",
        },
    ],
    "general_software": [
        {
            "key": "auth_access",
            "keywords": ["login", "auth", "authentication", "sso", "oauth", "role", "admin", "password", "user account"],
            "title": "Authentication & User Access Control",
            "category": "security",
            "description": "Whether users require accounts, login methods, and role permissions is not explicitly confirmed.",
            "impact": ["Authentication", "Access Control", "Database Architecture", "User Profiles"],
            "priority": "CRITICAL",
            "priority_reason": "Authentication and permissions affect database structure, API security, and user flows.",
            "question": "Do users need to log in, and what user roles or permission levels are required?",
        },
        {
            "key": "hosting_deployment",
            "keywords": ["aws", "gcp", "azure", "vercel", "render", "docker", "hosting", "cloud", "on-premise", "server"],
            "title": "Hosting, Infrastructure & Ownership",
            "category": "constraint",
            "description": "Target hosting environment, cloud account ownership, and deployment expectations are not specified.",
            "impact": ["Deployment Pipeline", "Infrastructure Cost", "Security"],
            "priority": "IMPORTANT",
            "priority_reason": "Hosting choice affects deployment setup, scalability, and ongoing operating expenses.",
            "question": "Where should this application be hosted, and who will manage the cloud accounts and domain?",
        },
        {
            "key": "timeline_budget",
            "keywords": ["deadline", "launch date", "weeks", "months", "budget", "$", "usd", "inr", "eur", "cost"],
            "title": "Target Deadline & Budget Constraints",
            "category": "deadline",
            "description": "Concrete launch date or budget envelope is missing or incomplete.",
            "impact": ["Project Schedule", "Feature Scope", "Resource Allocation"],
            "priority": "CRITICAL",
            "priority_reason": "Scope cannot be realistically planned without agreed timeline and budget boundaries.",
            "question": "What is your target launch date and approximate budget range for this release?",
        },
        {
            "key": "responsive_testing",
            "keywords": ["mobile", "responsive", "ios", "android", "testing", "qa", "acceptance"],
            "title": "Device Support & Acceptance Testing",
            "category": "non_functional",
            "description": "Supported devices/browsers and final acceptance testing criteria are not specified.",
            "impact": ["UI Layout", "QA Testing", "Definition of Done"],
            "priority": "IMPORTANT",
            "priority_reason": "Clear browser/mobile support and acceptance criteria prevent disputes at handover.",
            "question": "Which devices/browsers must be supported, and how will we verify final acceptance before sign-off?",
        },
        {
            "key": "maintenance_handover",
            "keywords": ["maintenance", "support", "warranty", "handover", "documentation"],
            "title": "Post-Launch Maintenance & Support",
            "category": "responsibility",
            "description": "Post-launch bug-fix window, maintenance, and documentation expectations are missing.",
            "impact": ["Support Agreement", "Project Handover"],
            "priority": "OPTIONAL",
            "priority_reason": "Sets clear expectations for post-launch support without blocking initial architecture.",
            "question": "Do you require ongoing maintenance or a post-launch support period after handover?",
        },
    ],
}


def detect_domain(text: str) -> Tuple[str, str]:
    """Infer project domain from explicit keywords in the request."""
    lower = text.lower()
    ecom_hits = sum(
        1
        for k in ("ecommerce", "e-commerce", "online store", "shopping", "cart", "checkout", "products", "orders", "catalog", "inventory")
        if k in lower
    )
    college_hits = sum(
        1
        for k in ("college", "university", "student", "faculty", "attendance", "exam", "grades", "timetable", "campus", "department", "fee")
        if k in lower
    )
    portfolio_hits = sum(
        1
        for k in ("portfolio", "freelance", "personal website", "resume", "case studies", "testimonials", "showcase my work", "about me")
        if k in lower
    )

    if ecom_hits >= 2 and ecom_hits >= college_hits:
        return "ecommerce", "E-Commerce & Retail Web Application"
    if college_hits >= 2:
        return "college_management", "College / Academic Management System"
    if portfolio_hits >= 2:
        return "portfolio_website", "Portfolio / Personal Brand Website"
    return "general_software", "Custom Web / Software Application"


def _categorize_sentence(sentence: str) -> str:
    lower = sentence.lower()
    if any(k in lower for k in ("budget", "$", "usd", "inr", "₹", "eur", "cost", "price", "rs.")):
        return "budget"
    if any(k in lower for k in ("deadline", "by ", "launch", "weeks", "months", "asap", "soon", "next week", "quarter", "timeline")):
        return "deadline"
    if any(k in lower for k in ("security", "encrypt", "auth", "login", "password", "rbac", "role", "ssl", "gdpr", "privacy", "secure")):
        return "security"
    if any(k in lower for k in ("integrate", "api", "stripe", "razorpay", "paypal", "crm", "whatsapp", "email", "sms", "gateway", "webhook")):
        return "integration"
    if any(k in lower for k in ("client will", "we will provide", "you will", "your team", "our team", "responsible", "deliver", "handover", "maintain")):
        return "responsibility"
    if any(k in lower for k in ("page", "home", "about", "contact", "landing", "dashboard", "portal", "screen")):
        return "page"
    if any(k in lower for k in ("must not", "only ", "without", "constraint", "limit", "browser", "mobile", "host", "aws", "react", "python")):
        return "constraint"
    if any(k in lower for k in ("fast", "scalable", "uptime", "performance", "responsive", "accessible", "load")):
        return "non_functional"
    if any(k in lower for k in ("deliverable", "source code", "documentation", "apk", "deployment", "design file", "figma")):
        return "deliverable"
    if any(k in lower for k in ("feature", "search", "filter", "cart", "checkout", "upload", "export", "report", "track", "notify")):
        return "feature"
    return "functional"


def _detect_conflicts(original_request: str, statements: List[StatementSpan]) -> List[ConflictItem]:
    """Detect potentially contradictory statements without auto-choosing either one."""
    conflicts: List[ConflictItem] = []
    stmt_pairs: List[Tuple[StatementSpan, str]] = [(s, s.text.lower()) for s in statements]

    def add_conflict(title: str, s1: StatementSpan, s2: StatementSpan, explanation: str, question: str, severity: str = "HIGH"):
        # Avoid duplicate conflict pairs
        for existing in conflicts:
            if {existing.statement_a, existing.statement_b} == {s1.text, s2.text}:
                return
        conflicts.append(
            ConflictItem(
                id=f"CONF-{len(conflicts) + 1:02d}",
                title=title,
                statement_a=s1.text,
                statement_a_span=[s1.span_start, s1.span_end],
                statement_b=s2.text,
                statement_b_span=[s2.span_start, s2.span_end],
                conflict_explanation=explanation,
                severity=severity,  # type: ignore[arg-type]
                resolution_question=question,
            )
        )

    # 1. No-login / guest-only vs user-specific features (order history, dashboard, saved items, student portal)
    no_login_stmts = [
        s for s, l in stmt_pairs
        if re.search(r"\b(no login|without login|don't need login|do not need login|no accounts|no registration|no sign ?up|public only)\b", l)
    ]
    account_dependent_stmts = [
        s for s, l in stmt_pairs
        if re.search(r"\b(order history|my orders|user profile|saved items|wishlist|personal dashboard|role-based|student login|faculty login|admin panel|track their orders)\b", l)
    ]
    if no_login_stmts and account_dependent_stmts:
        add_conflict(
            "Authentication vs. User-Specific Features Conflict",
            no_login_stmts[0],
            account_dependent_stmts[0],
            "One statement excludes user login/accounts, while another requests user-specific or protected features that typically require authenticated sessions.",
            "You mentioned avoiding login/accounts, yet also requested user-specific features—how should users access personal/protected data without accounts?",
        )

    # 2. Timeline conflict (e.g., ASAP / few days / next week vs multi-month / phased / complex)
    urgent_stmts = [
        s for s, l in stmt_pairs
        if re.search(r"\b(next week|this week|few days|3 days|5 days|1 week|asap|immediately|urgent)\b", l)
    ]
    longer_or_heavy_stmts = [
        s for s, l in stmt_pairs
        if re.search(r"\b(\d+\s*months?|quarter|full custom|enterprise|multi-vendor|complete erp|real-time|mobile apps?)\b", l)
    ]
    if urgent_stmts and longer_or_heavy_stmts and urgent_stmts[0].id != longer_or_heavy_stmts[0].id:
        add_conflict(
            "Delivery Timeline vs. Scope / Schedule Conflict",
            urgent_stmts[0],
            longer_or_heavy_stmts[0],
            "One statement implies an urgent/immediate turnaround, while another specifies a longer schedule or complex enterprise scope.",
            "Which timeline takes priority: an urgent initial MVP release or the full-scope delivery date?",
        )

    # 3. Simple/static/minimal vs rich interactive / backend-heavy requirements
    static_simple_stmts = [
        s for s, l in stmt_pairs
        if re.search(r"\b(static website|simple static|just a basic|brochure site|no backend|no database)\b", l)
    ]
    dynamic_stmts = [
        s for s, l in stmt_pairs
        if re.search(r"\b(cms|admin dashboard|blog|contact form|database|payment|checkout|real-time|analytics|login)\b", l)
    ]
    if static_simple_stmts and dynamic_stmts and static_simple_stmts[0].id != dynamic_stmts[0].id:
        add_conflict(
            "Static/Minimal Architecture vs. Dynamic Functionality",
            static_simple_stmts[0],
            dynamic_stmts[0],
            "One statement requests a static/no-backend build, while another requires dynamic data storage, admin editing, or server-side workflows.",
            "Should this remain a purely static site, or do you want backend/CMS capabilities for the dynamic features mentioned?",
        )

    # 4. Payment contradiction (no online payment / cash only vs online checkout / Stripe / cards)
    no_pay_stmts = [
        s for s, l in stmt_pairs
        if re.search(r"\b(no online payment|cash only|offline payment|inquiry only|no payment)\b", l)
    ]
    online_pay_stmts = [
        s for s, l in stmt_pairs
        if re.search(r"\b(online checkout|pay online|stripe|razorpay|paypal|credit card|online fee payment|card payment)\b", l)
    ]
    if no_pay_stmts and online_pay_stmts:
        add_conflict(
            "Online Payment vs. Offline/No-Payment Requirement",
            no_pay_stmts[0],
            online_pay_stmts[0],
            "One statement excludes online payments while another requests online checkout or card/gateway processing.",
            "Should online payments be enabled at launch, or should transactions stay offline/cash-only?",
        )

    # 5. Platform contradiction (web-only vs native mobile apps)
    web_only_stmts = [
        s for s, l in stmt_pairs
        if re.search(r"\b(web only|website only|browser only|no mobile app)\b", l)
    ]
    mobile_app_stmts = [
        s for s, l in stmt_pairs
        if re.search(r"\b(ios app|android app|mobile app|app store|play store|push notifications)\b", l)
    ]
    if web_only_stmts and mobile_app_stmts:
        add_conflict(
            "Web-Only Scope vs. Native Mobile App Expectation",
            web_only_stmts[0],
            mobile_app_stmts[0],
            "One statement restricts the project to web-only, while another references mobile app store deliverables or native app features.",
            "Are native iOS/Android apps required in this phase, or is a mobile-responsive web app sufficient?",
        )

    return conflicts


def _heuristic_extract_candidates(original_request: str) -> Dict[str, Any]:
    """
    Genuine deterministic NLP/heuristic analyzer for demo mode (or fallback when no API key is set).
    Works dynamically on ANY pasted client request without hardcoded responses.
    """
    domain_type, domain_label = detect_domain(original_request)
    statements = segment_statements(original_request)
    lower_full = original_request.lower()

    candidates: List[Dict[str, Any]] = []
    ambiguities: List[AmbiguityItem] = []
    seen_amb_terms = set()

    req_idx = 1
    for stmt in statements:
        text = stmt.text.strip()
        if len(text) < 6:
            continue
        lower_stmt = text.lower()

        # Check for ambiguous terms inside this statement
        stmt_amb_hits: List[str] = []
        for term, meta in AMBIGUITY_CATALOG.items():
            m = re.search(rf"\b{re.escape(term)}\b", lower_stmt)
            if m:
                stmt_amb_hits.append(term)
                if term not in seen_amb_terms:
                    seen_amb_terms.add(term)
                    abs_start = stmt.span_start + m.start()
                    abs_end = stmt.span_start + m.end()
                    ambiguities.append(
                        AmbiguityItem(
                            id=f"AMB-{len(ambiguities) + 1:02d}",
                            phrase=original_request[abs_start:abs_end],
                            context_sentence=text,
                            span_start=abs_start,
                            span_end=abs_end,
                            reason=meta["reason"],
                            interpretations=meta["interpretations"],
                            clarification_question=meta["question"],
                            linked_requirement_id=f"REQ-{req_idx:02d}",
                        )
                    )

        category = _categorize_sentence(text)
        # Determine whether statement is sufficiently concrete or unclear
        has_quantifier = bool(
            re.search(
                r"\b\d+\b|stripe|razorpay|paypal|react|next\.js|python|fastapi|postgres|sqlite|pdf|csv|qr|oauth|jwt|home|about|contact|dashboard|catalog|cart|checkout|attendance|fee|timetable|grades",
                lower_stmt,
            )
        )
        # Check open-ended hedging phrases
        is_hedged = bool(
            re.search(r"\b(maybe|probably|possibly|something like|kind of|sort of|not sure|let's see|etc|whatever)\b", lower_stmt)
        )

        classification = "confirmed"
        confidence = 0.88
        explanation = f"Explicitly stated by the client in statement {stmt.id}."

        if is_hedged or (stmt_amb_hits and not has_quantifier):
            classification = "unclear"
            confidence = 0.78
            reasons = []
            if stmt_amb_hits:
                reasons.append(f"contains vague term(s): {', '.join(stmt_amb_hits)}")
            if is_hedged:
                reasons.append("uses tentative/open-ended phrasing")
            explanation = f"Source statement is present, but lacks measurable acceptance criteria because it {' and '.join(reasons)}."
        elif stmt_amb_hits and has_quantifier:
            # Statement has both concrete items and an ambiguous modifier
            classification = "unclear"
            confidence = 0.80
            explanation = (
                f"Contains concrete scope elements alongside unquantified term(s) ({', '.join(stmt_amb_hits)}) "
                "that require measurable criteria."
            )

        # Build concise title from statement
        clean_title = re.sub(r"^[-*•\d.)\s]+", "", text).strip()
        if len(clean_title) > 72:
            clean_title = clean_title[:69].rstrip() + "..."

        candidates.append(
            {
                "id": f"REQ-{req_idx:02d}",
                "category": category,
                "title": clean_title,
                "description": text,
                "source_phrase": text,
                "classification": classification,
                "explanation": explanation,
                "confidence": confidence,
                "is_ai_suggestion": False,
                "impact_areas": [category.replace("_", " ").title()],
            }
        )
        req_idx += 1

    # Context-aware Missing Decision Detection
    missing_templates = DOMAIN_MISSING_DECISIONS.get(domain_type, DOMAIN_MISSING_DECISIONS["general_software"])
    # Also ensure general timeline/budget check if domain isn't general_software
    extra_checks = []
    if domain_type != "general_software":
        extra_checks.append(
            {
                "key": "budget_deadline",
                "keywords": ["budget", "$", "usd", "inr", "₹", "eur", "deadline", "launch date", "weeks", "months"],
                "title": "Confirmed Budget & Fixed Launch Deadline",
                "category": "budget",
                "description": "Explicit budget ceiling or fixed milestone/launch dates are missing from the request.",
                "impact": ["Project Schedule", "Scope Prioritization", "Commercial Agreement"],
                "priority": "CRITICAL",
                "priority_reason": "Without a confirmed budget and deadline, architectural trade-offs and sprint sizing cannot be finalized.",
                "question": "What is the target launch date and approved budget range for this project?",
            }
        )

    missing_decisions_meta: List[Dict[str, Any]] = []
    for item in [*missing_templates, *extra_checks]:
        if not any(kw in lower_full for kw in item["keywords"]):
            req_id = f"REQ-{req_idx:02d}"
            candidates.append(
                {
                    "id": req_id,
                    "category": item["category"],
                    "title": item["title"],
                    "description": item["description"],
                    "source_phrase": None,
                    "classification": "missing",
                    "explanation": f"Missing decision detected for {domain_label}: {item['description']}",
                    "confidence": 0.92,
                    "is_ai_suggestion": False,
                    "impact_areas": item["impact"],
                }
            )
            missing_decisions_meta.append({"req_id": req_id, **item})
            req_idx += 1

    conflicts = _detect_conflicts(original_request, statements)

    return {
        "domain_type": domain_type,
        "domain_label": domain_label,
        "statements": statements,
        "raw_candidates": candidates,
        "ambiguities": ambiguities,
        "conflicts": conflicts,
        "missing_decisions_meta": missing_decisions_meta,
    }


LLM_SYSTEM_PROMPT = """You are BriefReady's strict Requirement Extraction Engine.
Your central rule: "AI should not guess what a client means. It should help people discover what they have not clarified."

Analyze the client request and return ONLY valid JSON matching this schema:
{
  "domain_type": "ecommerce | college_management | portfolio_website | general_software",
  "domain_label": "Human-readable project category",
  "requirements": [
    {
      "id": "REQ-01",
      "category": "feature|page|deliverable|functional|non_functional|deadline|budget|responsibility|constraint|integration|security",
      "title": "Concise requirement title",
      "description": "What is requested or missing",
      "source_phrase": "EXACT verbatim substring copied from the client request, or null if classification is missing",
      "classification": "confirmed|unclear|missing|ai_suggestion",
      "explanation": "Why this classification applies",
      "confidence": 0.0-1.0,
      "is_ai_suggestion": false,
      "impact_areas": ["Area1", "Area2"]
    }
  ],
  "ambiguities": [
    {
      "id": "AMB-01",
      "phrase": "exact vague word or phrase from input",
      "context_sentence": "exact sentence from input",
      "reason": "Why it is ambiguous",
      "interpretations": ["Interpretation 1", "Interpretation 2"],
      "clarification_question": "Plain-language question for client"
    }
  ],
  "conflicts": [
    {
      "id": "CONF-01",
      "title": "Conflict title",
      "statement_a": "Exact quote A",
      "statement_b": "Exact quote B",
      "conflict_explanation": "Why they may conflict",
      "severity": "HIGH|MEDIUM",
      "resolution_question": "Neutral question asking client to choose"
    }
  ]
}

STRICT RULES:
1. Every "confirmed" or "unclear" item MUST include an exact verbatim "source_phrase" copied character-for-character from the client request.
2. Every "missing" decision MUST have "source_phrase": null.
3. Never convert inferred or recommended features into "confirmed"; mark any optional recommendation as "is_ai_suggestion": true and "classification": "ai_suggestion".
4. Never resolve conflicts automatically."""


async def _call_openai_compatible(original_request: str) -> Dict[str, Any]:
    url = f"{settings.OPENAI_BASE_URL.rstrip('/')}/chat/completions"
    headers = {
        "Authorization": f"Bearer {settings.OPENAI_API_KEY}",
        "Content-Type": "application/json",
    }
    payload = {
        "model": settings.OPENAI_MODEL,
        "temperature": 0.1,
        "response_format": {"type": "json_object"},
        "messages": [
            {"role": "system", "content": LLM_SYSTEM_PROMPT},
            {"role": "user", "content": f"CLIENT REQUEST:\n\"\"\"\n{original_request}\n\"\"\""},
        ],
    }
    async with httpx.AsyncClient(timeout=settings.LLM_TIMEOUT_SECONDS) as client:
        resp = await client.post(url, headers=headers, json=payload)
        resp.raise_for_status()
        data = resp.json()
        content = data["choices"][0]["message"]["content"]
        return json.loads(content)


async def _call_gemini(original_request: str) -> Dict[str, Any]:
    model = settings.GEMINI_MODEL
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    params = {"key": settings.GEMINI_API_KEY}
    payload = {
        "contents": [
            {
                "role": "user",
                "parts": [
                    {
                        "text": f"{LLM_SYSTEM_PROMPT}\n\nCLIENT REQUEST:\n\"\"\"\n{original_request}\n\"\"\""
                    }
                ],
            }
        ],
        "generationConfig": {
            "temperature": 0.1,
            "responseMimeType": "application/json",
        },
    }
    async with httpx.AsyncClient(timeout=settings.LLM_TIMEOUT_SECONDS) as client:
        resp = await client.post(url, params=params, json=payload)
        resp.raise_for_status()
        data = resp.json()
        text_part = data["candidates"][0]["content"]["parts"][0]["text"]
        return json.loads(text_part)


def _merge_llm_output(original_request: str, llm_json: Dict[str, Any]) -> Dict[str, Any]:
    """Normalize untrusted LLM JSON and enrich with span offsets before passing to Assumption Firewall."""
    statements = segment_statements(original_request)
    detected_domain, detected_label = detect_domain(original_request)

    domain_type = llm_json.get("domain_type") or detected_domain
    if domain_type not in ("ecommerce", "college_management", "portfolio_website", "general_software"):
        domain_type = detected_domain
    domain_label = llm_json.get("domain_label") or detected_label

    raw_candidates = []
    for idx, item in enumerate(llm_json.get("requirements", []), start=1):
        if not isinstance(item, dict):
            continue
        cat = item.get("category", "functional")
        valid_cats = {
            "feature", "page", "deliverable", "functional", "non_functional",
            "deadline", "budget", "responsibility", "constraint", "integration", "security",
        }
        if cat not in valid_cats:
            cat = "functional"
        cls = item.get("classification", "unclear")
        if cls not in ("confirmed", "unclear", "missing", "ai_suggestion"):
            cls = "unclear"
        raw_candidates.append(
            {
                "id": item.get("id") or f"REQ-{idx:02d}",
                "category": cat,
                "title": str(item.get("title", f"Requirement {idx}"))[:180],
                "description": str(item.get("description", ""))[:600],
                "source_phrase": item.get("source_phrase"),
                "classification": cls,
                "explanation": str(item.get("explanation", "Extracted by AI engine.")),
                "confidence": min(1.0, max(0.0, float(item.get("confidence", 0.8)))),
                "is_ai_suggestion": bool(item.get("is_ai_suggestion", False)),
                "impact_areas": [str(a) for a in item.get("impact_areas", []) if isinstance(a, str)],
            }
        )

    ambiguities: List[AmbiguityItem] = []
    for idx, amb in enumerate(llm_json.get("ambiguities", []), start=1):
        if not isinstance(amb, dict) or not amb.get("phrase"):
            continue
        phrase = str(amb["phrase"])
        pos = original_request.lower().find(phrase.lower())
        ambiguities.append(
            AmbiguityItem(
                id=amb.get("id") or f"AMB-{idx:02d}",
                phrase=phrase,
                context_sentence=str(amb.get("context_sentence", phrase)),
                span_start=pos if pos != -1 else None,
                span_end=(pos + len(phrase)) if pos != -1 else None,
                reason=str(amb.get("reason", "Ambiguous wording requires measurable criteria.")),
                interpretations=[str(i) for i in amb.get("interpretations", [])],
                clarification_question=str(
                    amb.get("clarification_question", f"Could you clarify what '{phrase}' means in measurable terms?")
                ),
            )
        )

    conflicts: List[ConflictItem] = []
    for idx, conf in enumerate(llm_json.get("conflicts", []), start=1):
        if not isinstance(conf, dict):
            continue
        s1 = str(conf.get("statement_a", ""))
        s2 = str(conf.get("statement_b", ""))
        if not s1 or not s2:
            continue
        conflicts.append(
            ConflictItem(
                id=conf.get("id") or f"CONF-{idx:02d}",
                title=str(conf.get("title", "Potential Requirement Conflict")),
                statement_a=s1,
                statement_b=s2,
                conflict_explanation=str(conf.get("conflict_explanation", "Statements may contradict each other.")),
                severity="HIGH" if conf.get("severity") != "MEDIUM" else "MEDIUM",
                resolution_question=str(conf.get("resolution_question", "Please clarify which requirement should take precedence.")),
            )
        )

    # Also merge deterministic missing/conflict safety net if LLM missed obvious ones
    heuristic = _heuristic_extract_candidates(original_request)
    if not conflicts and heuristic["conflicts"]:
        conflicts = heuristic["conflicts"]

    return {
        "domain_type": domain_type,
        "domain_label": domain_label,
        "statements": statements,
        "raw_candidates": raw_candidates if raw_candidates else heuristic["raw_candidates"],
        "ambiguities": ambiguities if ambiguities else heuristic["ambiguities"],
        "conflicts": conflicts,
        "missing_decisions_meta": heuristic["missing_decisions_meta"],
    }


async def extract_intelligence(
    original_request: str,
    prefer_ai: bool = True,
) -> Tuple[Dict[str, Any], str, str]:
    """
    Run AI extraction if configured and requested; otherwise clearly run Deterministic Demo Mode.
    Retries transient LLM errors once before falling back safely.
    """
    if prefer_ai and settings.has_live_ai_key:
        provider = settings.LLM_PROVIDER.lower().strip()
        use_openai = (provider == "openai") or (provider == "auto" and bool(settings.OPENAI_API_KEY.strip()))
        use_gemini = (provider == "gemini") or (provider == "auto" and not use_openai and bool(settings.GEMINI_API_KEY.strip()))

        for attempt in range(2):
            try:
                if use_openai:
                    llm_json = await _call_openai_compatible(original_request)
                    return (
                        _merge_llm_output(original_request, llm_json),
                        "ai_live",
                        f"Live AI Analysis ({settings.OPENAI_MODEL}) + Independent Backend Assumption Firewall",
                    )
                if use_gemini:
                    llm_json = await _call_gemini(original_request)
                    return (
                        _merge_llm_output(original_request, llm_json),
                        "ai_live",
                        f"Live AI Analysis ({settings.GEMINI_MODEL}) + Independent Backend Assumption Firewall",
                    )
            except Exception as exc:
                logger.warning("Live AI extraction attempt %d failed: %s", attempt + 1, exc)

        # Fallback if API fails
        return (
            _heuristic_extract_candidates(original_request),
            "deterministic_demo",
            "Deterministic Demo Mode (Live AI API unavailable or returned invalid response; running local NLP & Assumption Firewall)",
        )

    return (
        _heuristic_extract_candidates(original_request),
        "deterministic_demo",
        "Deterministic Demo Mode (No external LLM API key configured; running local NLP extraction + Independent Assumption Firewall)",
    )
