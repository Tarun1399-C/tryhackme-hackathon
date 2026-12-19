"""Clearly labelled demonstration sample requests showcasing ambiguity, missing decisions, and conflicts."""

from typing import List, Dict


DEMO_SAMPLES: List[Dict[str, str]] = [
    {
        "id": "sample-ecommerce",
        "title": "UrbanCraft E-Commerce Store",
        "domain": "E-Commerce Website",
        "badge": "Demonstration Sample",
        "summary": "Showcases missing payment/shipping decisions, vague terms ('modern', 'fast'), and an auth vs. order-history conflict.",
        "request_text": (
            "Hi team, we want to build an online shopping website for our handmade leather goods brand UrbanCraft.\n"
            "We need a Home page, Product Catalog with category filters, Product Detail pages, Shopping Cart, and Checkout.\n"
            "Customers should be able to view their order history and track their orders easily.\n"
            "To keep onboarding frictionless, we don't need login or customer registration on the site.\n"
            "The design should look modern, clean, and user-friendly, and the site must be very fast and scalable.\n"
            "We want to launch ASAP, ideally next week, though we also plan to expand into a multi-vendor marketplace with full custom ERP sync.\n"
            "Let us know what you need from us to get started!"
        ),
    },
    {
        "id": "sample-college",
        "title": "Apex Institute College Management System",
        "domain": "College Management System",
        "badge": "Demonstration Sample",
        "summary": "Showcases RBAC/SSO/grading gaps, 'secure' & 'seamless' ambiguity, and an offline vs. online fee payment conflict.",
        "request_text": (
            "We are looking to develop a College Management System for Apex Institute serving around 2,500 students and 120 faculty members.\n"
            "Confirmed modules needed: Student Directory, Faculty Portal, Daily Attendance Tracking, Exam Timetable, and Semester Grades Publication.\n"
            "The portal must be secure, intuitive, and integrate seamlessly with our existing workflows.\n"
            "Students should be able to pay their semester fees via online checkout with credit cards or UPI.\n"
            "At the same time, our accounts department insists on no online payment processing and cash-only fee receipts at the campus counter.\n"
            "Please deliver a professional platform with clean dashboards, automated reports, etc. before the new semester begins."
        ),
    },
    {
        "id": "sample-portfolio",
        "title": "Maya Lin Freelance Product Designer Portfolio",
        "domain": "Freelance Portfolio Website",
        "badge": "Demonstration Sample",
        "summary": "Showcases CMS vs. static architecture conflict, vague 'simple & attractive' wording, and missing asset ownership.",
        "request_text": (
            "Hey! I need a freelance portfolio website to showcase my UI/UX design case studies to startup founders.\n"
            "Include a Hero landing section, About Me page, 6 Case Study detail pages, Testimonials slider, and a Contact Form.\n"
            "It should feel simple, modern, and professional with smooth animations.\n"
            "Keep it a simple static website with no backend or database at all so maintenance is zero.\n"
            "Also, I need an admin dashboard where I can log in anytime to publish new blog articles and edit case studies myself.\n"
            "Budget is around $1,200 and I'd love to go live soon."
        ),
    },
]
