#!/usr/bin/env python3
"""Generate a large synthetic document fixture for scale and performance checks.

Creates a realistic 2-year document fixture (Q1 2024 - Q4 2025) for a
fictional persona based on Luca Rossi, founder of Refactoring.

The curated `demo-documents/` fixture is intentionally small and lives in git.
This script generates the larger corpus on demand outside that checked-in QA
fixture.

Usage:
  python3 scripts/generate_demo_documents.py
  python3 scripts/generate_demo_documents.py --output /tmp/demo-documents-large
"""

import argparse
import random
import shutil
from pathlib import Path

from demo_document_data import (
    AREAS,
    EVERGREENS,
    EXPERIMENTS,
    GOALS,
    MEASURES,
    MONTH_NAMES,
    NOTES,
    PERSONS,
    PROJECTS,
    QUARTER_SLUGS,
    Q_LABEL,
    Q_MONTHS,
    Q_START,
    Q_YEAR,
    RESPONSIBILITIES,
    REV_TRAJ,
    SUB_TRAJ,
    TOPICS,
)
from demo_document_events import DemoDocumentEvents

random.seed(42)

DEFAULT_DOCUMENTS = Path(__file__).resolve().parent.parent / "generated-fixtures" / "demo-documents-large"
DOCUMENTS = DEFAULT_DOCUMENTS
SUBDIRS = [
    "area", "responsibility", "measure", "target", "goal", "year",
    "quarter", "month", "project", "experiment", "procedure", "task",
    "person", "topic", "event", "evergreen", "note",
]
COUNTS: dict[str, int] = {}

# ── Helpers ──────────────────────────────────────────────────────
_UNQUOTED = {
    "Open", "Done", "Draft", "Published", "Abandoned", "Behind",
    "Year", "Quarter", "Month", "Area", "Responsibility", "Measure",
    "Target", "Goal", "Project", "Experiment", "Procedure", "Task",
    "Person", "Topic", "Event", "Evergreen", "Note",
    "Weekly", "Bi-weekly", "Monthly", "Quarterly", "Daily",
}


def wl(slug: str) -> str:
    return f"[[{slug}]]"


def fm(fields: dict) -> str:
    lines = ["---"]
    for k, v in fields.items():
        if isinstance(v, list):
            inner = ", ".join(f'"{i}"' for i in v)
            lines.append(f"{k}: [{inner}]")
        elif isinstance(v, (int, float)):
            lines.append(f"{k}: {v}")
        elif isinstance(v, str) and v in _UNQUOTED:
            lines.append(f"{k}: {v}")
        else:
            lines.append(f'{k}: "{v}"')
    lines.append("---")
    return "\n".join(lines)


def write_md(subdir: str, slug: str, fields: dict, body: str):
    path = DOCUMENTS / subdir / f"{slug}.md"
    path.write_text(fm(fields) + "\n" + body.rstrip() + "\n", encoding="utf-8")
    COUNTS[subdir] = COUNTS.get(subdir, 0) + 1


def month_slug_to_q(ms: str) -> str:
    y, m = ms.split("-")
    qi = (int(m) - 1) // 3 + 1
    return f"{y[2:]}{'' if y == '2024' else ''}q{qi}" if y == "2024" else f"{y[2:]}q{qi}"



def reset_documents():
    COUNTS.clear()
    if DOCUMENTS.exists():
        shutil.rmtree(DOCUMENTS)
    for sub in SUBDIRS:
        (DOCUMENTS / sub).mkdir(parents=True, exist_ok=True)


def generate_years():
    for year in ["2024", "2025"]:
        quarters = [q for q in QUARTER_SLUGS if q.startswith(year[2:])]
        write_md("year", year, {
            "aliases": [year],
            "Is A": "Year",
            "Created at": f"{year}-01-01",
            "Has": [wl(q) for q in quarters],
        }, f"# {year}\nAnother year of building Refactoring, shipping content, and growing the audience. Review written in December.")


def generate_quarters():
    for q in QUARTER_SLUGS:
        projects_in_q = [p[0] for p in PROJECTS if p[2] == q]
        write_md("quarter", q, {
            "aliases": [Q_LABEL[q]],
            "Is A": "Quarter",
            "Created at": Q_START[q],
            "Belongs to": wl(Q_YEAR[q]),
            "Has": [wl(p) for p in projects_in_q],
            "Status": "Done" if q < "25q4" else "Open",
        }, f"# {Q_LABEL[q]}\nQuarterly review for {Q_LABEL[q]}. See projects and targets below.")


def generate_months():
    rating_cycle = ["😄", "🤩", "😄", "😄", "😐", "🤩", "😄", "🤩", "😄", "😐", "😄", "😄"]
    month_tones = ["difficult", "solid", "great", "mixed"]
    month_idx = 0

    for q in QUARTER_SLUGS:
        for month_slug in Q_MONTHS[q]:
            year, month = month_slug.split("-")
            month_name = MONTH_NAMES[int(month)]
            rating = rating_cycle[month_idx % len(rating_cycle)]
            tone = month_tones[month_idx % len(month_tones)]
            write_md("month", month_slug, {
                "aliases": [f"{month_name} {year}"],
                "Is A": "Month",
                "Created at": f"{month_slug}-28",
                "Belongs to": wl(q),
                "Rating": rating,
            }, f"# {month_name} {year}\nMonthly review. A {tone} month overall.")
            month_idx += 1


def generate_areas():
    for slug, name, responsibility_slugs in AREAS:
        write_md("area", slug, {
            "aliases": [name],
            "Is A": "Area",
            "Has": [wl(resp) for resp in responsibility_slugs],
        }, f"# {name}\nOne of the core life/work areas.")


def generate_responsibilities():
    for slug, name, area, measures, procedures, body in RESPONSIBILITIES:
        write_md("responsibility", slug, {
            "aliases": [name],
            "Is A": "Responsibility",
            "Belongs to": wl(area),
            "Has Measures": [wl(measure) for measure in measures],
            "Has Procedures": [wl(proc) for proc in procedures],
            "Status": "Open",
        }, f"# {name}\n{body}")


def generate_measures():
    for slug, name, responsibility, unit in MEASURES:
        write_md("measure", slug, {
            "aliases": [name],
            "Is A": "Measure",
            "Belongs to": wl(responsibility),
            "Unit": unit,
        }, f"# {name}\nTracked monthly via spreadsheet. Unit: {unit}.")


def completed_target_status(actual, goal, quarter_status, lower_is_better=False):
    if quarter_status == "Open":
        return quarter_status
    reached = actual <= goal if lower_is_better else actual >= goal
    return "Done" if reached else "Behind"


def generate_targets():
    open_quarters = {"25q3", "25q4"}

    for quarter in QUARTER_SLUGS:
        _, subscribers_goal = SUB_TRAJ[quarter]
        revenue_goal = REV_TRAJ[quarter]
        quarter_status = "Open" if quarter in open_quarters else "Done"

        actual_subscribers = random.randint(subscribers_goal - 800, subscribers_goal + 500)
        write_md("target", f"target-subscribers-{quarter}", {
            "aliases": [f"Subscribers {Q_LABEL[quarter]}"],
            "Is A": "Target",
            "Belongs to": wl(quarter),
            "Measure": wl("measure-subscribers"),
            "Goal value": subscribers_goal,
            "Actual value": actual_subscribers if quarter not in open_quarters else None,
            "Status": completed_target_status(actual_subscribers, subscribers_goal, quarter_status),
        }, f"# Subscribers Target {Q_LABEL[quarter]}\nTarget: {subscribers_goal:,} subscribers by end of quarter.")

        actual_revenue = random.randint(int(revenue_goal * 0.9), int(revenue_goal * 1.15))
        write_md("target", f"target-revenue-{quarter}", {
            "aliases": [f"Revenue {Q_LABEL[quarter]}"],
            "Is A": "Target",
            "Belongs to": wl(quarter),
            "Measure": wl("measure-sponsorship-mrr"),
            "Goal value": revenue_goal,
            "Actual value": actual_revenue if quarter not in open_quarters else None,
            "Status": completed_target_status(actual_revenue, revenue_goal, quarter_status),
        }, f"# Revenue Target {Q_LABEL[quarter]}\nTarget: €{revenue_goal:,}/month MRR by end of quarter.")

        hr_goal = 54 - QUARTER_SLUGS.index(quarter) // 2
        actual_hr = random.randint(hr_goal - 2, hr_goal + 3)
        write_md("target", f"target-resting-hr-{quarter}", {
            "aliases": [f"Resting HR {Q_LABEL[quarter]}"],
            "Is A": "Target",
            "Belongs to": wl(quarter),
            "Measure": wl("measure-resting-hr"),
            "Goal value": hr_goal,
            "Actual value": actual_hr if quarter not in open_quarters else None,
            "Status": completed_target_status(actual_hr, hr_goal, quarter_status, lower_is_better=True),
        }, f"# Resting HR Target {Q_LABEL[quarter]}\nTarget: resting HR < {hr_goal} bpm.")

        actual_books = random.randint(4, 7) if quarter not in open_quarters else None
        write_md("target", f"target-books-{quarter}", {
            "aliases": [f"Books {Q_LABEL[quarter]}"],
            "Is A": "Target",
            "Belongs to": wl(quarter),
            "Measure": wl("measure-books-per-month"),
            "Goal value": 6,
            "Actual value": actual_books,
            "Status": quarter_status,
        }, f"# Books Target {Q_LABEL[quarter]}\nTarget: 6 books in the quarter (2/month).")


def generate_goals():
    for slug, name, year, status, body in GOALS:
        write_md("goal", slug, {
            "aliases": [name],
            "Is A": "Goal",
            "Belongs to": wl(year),
            "Status": status,
        }, f"# {name}\n{body}")


def generate_projects():
    for slug, title, quarter, responsibility, status, body in PROJECTS:
        write_md("project", slug, {
            "aliases": [title],
            "Is A": "Project",
            "Belongs to": wl(quarter),
            "Advances": wl(responsibility),
            "Status": status,
            "Owner": wl("person-luca-rossi"),
        }, f"# {title}\n{body}")


def generate_experiments():
    for slug, title, quarter, status, body in EXPERIMENTS:
        write_md("experiment", slug, {
            "aliases": [title],
            "Is A": "Experiment",
            "Belongs to": wl(quarter),
            "Status": status,
            "Owner": wl("person-luca-rossi"),
        }, f"# {title}\n{body}")


def build_procedure_map():
    return {
        "procedure-weekly-newsletter": ("Weekly Newsletter", "responsibility-content-production", "Weekly", "Draft, edit, and publish the weekly Refactoring newsletter. Includes essay writing, curated links, and sponsor block."),
        "procedure-monthly-subscriber-metrics": ("Monthly Subscriber Metrics Review", "responsibility-grow-newsletter", "Monthly", "Review subscriber growth, churn, open rates, and click rates. Update the tracking spreadsheet."),
        "procedure-referral-program": ("Referral Program Management", "responsibility-grow-newsletter", "Weekly", "Check referral program performance. Reward top referrers. A/B test referral copy."),
        "procedure-welcome-email-sequence": ("Welcome Email Sequence Review", "responsibility-grow-newsletter", "Monthly", "Review and update the onboarding email sequence for new subscribers."),
        "procedure-seo-content-optimization": ("SEO Content Optimization", "responsibility-grow-newsletter", "Monthly", "Update existing articles with new keywords, internal links, and improved structure."),
        "procedure-monthly-sponsor-report": ("Monthly Sponsor Report", "responsibility-sponsorships", "Monthly", "Prepare and send monthly performance reports to active sponsors. Include clicks, opens, and feedback."),
        "procedure-quarterly-sponsor-outreach": ("Quarterly Sponsor Outreach", "responsibility-sponsorships", "Quarterly", "Identify and contact 20+ potential sponsors each quarter. Use Airtable to track pipeline."),
        "procedure-sponsor-onboarding": ("Sponsor Onboarding", "responsibility-sponsorships", "As needed", "Onboard new sponsors: brief, creative review, scheduling, and invoice."),
        "procedure-invoice-processing": ("Invoice Processing", "responsibility-sponsorships", "Monthly", "Send invoices to sponsors and follow up on outstanding payments."),
        "procedure-sponsor-renewal": ("Sponsor Renewal Process", "responsibility-sponsorships", "Quarterly", "Review upcoming sponsor contract expirations and initiate renewal conversations."),
        "procedure-monthly-pillar-planning": ("Monthly Content Planning", "responsibility-content-production", "Monthly", "Plan the next month's newsletter topics, essays, and pillar article schedule."),
        "procedure-social-media-scheduling": ("Social Media Scheduling", "responsibility-content-production", "Weekly", "Schedule LinkedIn and Twitter posts repurposing newsletter content."),
        "procedure-newsletter-ab-testing": ("Newsletter A/B Testing", "responsibility-content-production", "Bi-weekly", "Run subject line and content A/B tests. Analyze results and document learnings."),
        "procedure-content-calendar-review": ("Content Calendar Review", "responsibility-content-production", "Weekly", "Review and update the content calendar. Ensure 4-week runway of planned topics."),
        "procedure-editorial-review": ("Editorial Review", "responsibility-content-production", "Weekly", "Review Sara's editing suggestions. Give feedback and approve final drafts."),
        "procedure-evergreen-content-audit": ("Evergreen Content Audit", "responsibility-content-production", "Quarterly", "Audit existing evergreen articles for accuracy, updated links, and improvement opportunities."),
        "procedure-newsletter-metrics-weekly": ("Weekly Newsletter Metrics", "responsibility-content-production", "Weekly", "Review open rate, click rate, and unsubscribes for the latest newsletter edition."),
        "procedure-podcast-recording": ("Podcast Recording", "responsibility-podcast", "Bi-weekly", "Record bi-weekly podcast episode. Prep call with guest, record 60-90 min, send for editing."),
        "procedure-podcast-guest-outreach": ("Podcast Guest Outreach", "responsibility-podcast", "Monthly", "Identify and contact 5 potential guests. Maintain a 3-month booking horizon."),
        "procedure-podcast-editing": ("Podcast Editing Review", "responsibility-podcast", "Bi-weekly", "Review Paco's edit of the latest episode. Approve or request changes."),
        "procedure-podcast-show-notes": ("Podcast Show Notes", "responsibility-podcast", "Bi-weekly", "Write show notes and episode summary for the Refactoring website and newsletter."),
        "procedure-podcast-analytics": ("Podcast Analytics Review", "responsibility-podcast", "Monthly", "Review download numbers, listener retention, and episode performance by topic."),
        "procedure-weekly-team-sync": ("Weekly Team Sync", "responsibility-team-management", "Weekly", "Monday 10am team sync. Agenda: blockers, priorities, coordination."),
        "procedure-biweekly-1on1-matteo": ("1:1 with Matteo", "responsibility-team-management", "Bi-weekly", "Bi-weekly 1:1 with Matteo. Cover: sponsor pipeline, blockers, personal growth, feedback."),
        "procedure-biweekly-1on1-paco": ("1:1 with Paco", "responsibility-team-management", "Bi-weekly", "Bi-weekly 1:1 with Paco. Cover: operations updates, tooling, process improvements, feedback."),
        "procedure-biweekly-1on1-sara": ("1:1 with Sara", "responsibility-team-management", "Bi-weekly", "Bi-weekly 1:1 with Sara. Cover: content quality, workload, professional development, feedback."),
        "procedure-quarterly-team-retro": ("Quarterly Team Retrospective", "responsibility-team-management", "Quarterly", "End-of-quarter team retrospective: what went well, what didn't, what to change."),
        "procedure-weekly-cycling-block": ("Weekly Cycling Training Block", "responsibility-health-fitness", "Weekly", "3 rides per week: Tuesday (intervals), Thursday (endurance), Saturday (long ride)."),
        "procedure-gym-routine": ("Gym Strength Routine", "responsibility-health-fitness", "Weekly", "2x/week gym: Monday and Wednesday. Compound lifts + core work."),
        "procedure-monthly-health-review": ("Monthly Health Review", "responsibility-health-fitness", "Monthly", "Track resting HR, weight, HRV, sleep quality. Adjust training load if needed."),
        "procedure-race-preparation": ("Race Preparation", "responsibility-health-fitness", "As needed", "1-week taper before a gran fondo: reduce volume, maintain intensity, focus on nutrition and sleep."),
        "procedure-monthly-portfolio-review": ("Monthly Portfolio Review", "responsibility-personal-finance", "Monthly", "Review investment portfolio performance. Rebalance if drift > 5%. Track savings rate."),
        "procedure-quarterly-financial-planning": ("Quarterly Financial Planning", "responsibility-personal-finance", "Quarterly", "Quarterly financial review: income, expenses, savings rate, and progress toward net worth target."),
        "procedure-weekly-reading-session": ("Weekly Reading Session", "responsibility-learning", "Weekly", "Sunday morning: 2-3 hours of focused reading. No phone, coffee, and a good book."),
        "procedure-evergreen-note-writing": ("Evergreen Note Writing", "responsibility-learning", "Weekly", "Write 1-2 evergreen notes per week from recent reading, conversations, or observations."),
    }


def generate_procedures():
    for proc_slug, (proc_name, responsibility, cadence, body) in build_procedure_map().items():
        write_md("procedure", proc_slug, {
            "aliases": [proc_name],
            "Is A": "Procedure",
            "Belongs to": wl(responsibility),
            "Cadence": cadence,
            "Owner": wl("person-luca-rossi"),
        }, f"# {proc_name}\n{body}")


def build_task_templates():
    return [
        ("Write Q{q} retrospective", "24q1", "Done"),
        ("Update website About page", "24q1", "Done"),
        ("Fix broken links in newsletter archive", "24q1", "Done"),
        ("Set up new analytics dashboard", "24q2", "Done"),
        ("Create sponsor media kit PDF", "24q2", "Done"),
        ("Update editorial guidelines for Sara", "24q2", "Done"),
        ("Research gran fondo training plans", "24q2", "Done"),
        ("Write podcast pitch template", "24q3", "Done"),
        ("Review and update pricing page", "24q3", "Done"),
        ("Archive Q2 sponsor contracts", "24q3", "Done"),
        ("Create onboarding checklist for new subscribers", "24q3", "Done"),
        ("Set up automated welcome sequence", "24q4", "Done"),
        ("Prepare Q4 sponsor renewal emails", "24q4", "Done"),
        ("Write 2024 annual review post", "24q4", "Done"),
        ("Update team role descriptions", "24q4", "Done"),
        ("Create content library for repurposing", "24q4", "Done"),
        ("Set up new Airtable base for 2025 sponsors", "25q1", "Done"),
        ("Review and update newsletter footer", "25q1", "Done"),
        ("Write referral program landing page copy", "25q1", "Done"),
        ("Research new podcast guest categories", "25q1", "Done"),
        ("Update cycling training plan for spring", "25q1", "Done"),
        ("Create Q2 sponsor pitch deck", "25q1", "Done"),
        ("Archive 2024 financial records", "25q1", "Done"),
        ("Migrate newsletter archive to new template", "25q2", "Done"),
        ("Write e-book outline", "25q2", "Done"),
        ("Set up community Discord structure", "25q2", "Done"),
        ("Research LeadDev London conference", "25q2", "Done"),
        ("Update podcast description and tags", "25q2", "Done"),
        ("Review team compensation packages", "25q2", "Done"),
        ("Create sponsor case studies", "25q3", "Done"),
        ("Write e-book first draft (ch 1-5)", "25q3", "Done"),
        ("Plan London trip logistics", "25q3", "Done"),
        ("Update website with new subscriber milestone", "25q3", "Done"),
        ("Prepare Q4 content calendar", "25q3", "Done"),
        ("Review portfolio allocation Q3", "25q3", "Done"),
        ("Write 2026 sponsorship prospectus", "25q4", "Open"),
        ("Plan 2026 editorial calendar", "25q4", "Open"),
        ("Update team handbook", "25q4", "Open"),
        ("Book travel for January conferences", "25q4", "Open"),
        ("Write end-of-year letter to subscribers", "25q4", "Open"),
        ("Review and renew tool subscriptions", "25q4", "Open"),
        ("Archive 2025 sponsor contracts", "25q4", "Open"),
        ("Set up 2026 tracking spreadsheets", "25q4", "Open"),
        ("Update podcast listing on all platforms", "25q4", "Open"),
        ("Write Q4 retrospective", "25q4", "Open"),
    ]


def generate_tasks():
    for index, (title, quarter, status) in enumerate(build_task_templates(), start=1):
        rendered_title = title.replace("{q}", quarter.upper())
        write_md("task", f"task-{quarter}-{index:02d}", {
            "aliases": [rendered_title],
            "Is A": "Task",
            "Belongs to": wl(quarter),
            "Status": status,
            "Owner": wl("person-luca-rossi"),
        }, f"# {rendered_title}\n")


def generate_people():
    for slug, name, tier, tags, bio in PERSONS:
        write_md("person", slug, {
            "aliases": [name],
            "Is A": "Person",
            "Tier": tier,
            "Tags": tags,
        }, f"# {name}\n{bio}")


def generate_topics():
    for slug, name, description in TOPICS:
        write_md("topic", slug, {
            "aliases": [name],
            "Is A": "Topic",
        }, f"# {name}\n{description}")




def generate_events():
    DemoDocumentEvents(write_md, wl).generate_events()


def generate_evergreens():
    for slug, title, topics, body in EVERGREENS:
        write_md("evergreen", slug, {
            "aliases": [title],
            "Is A": "Evergreen",
            "Topics": [wl(topic) for topic in topics],
            "Status": "Published",
        }, f"# {title}\n{body}")


def generate_notes():
    for slug, title, author, topic, url, body in NOTES:
        write_md("note", slug, {
            "aliases": [title],
            "Is A": "Note",
            "Author": author,
            "Topics": [wl(topic)],
            "URL": url,
        }, f"# {title}\n*{author}*\n\n{body}")


def print_summary():
    total = sum(COUNTS.values())
    print(f"\n✅ Large fixture generated at: {DOCUMENTS}\n")
    print(f"{'Type':<25} {'Count':>6}")
    print("-" * 33)
    for note_type, count in sorted(COUNTS.items()):
        print(f"{note_type:<25} {count:>6}")
    print("-" * 33)
    print(f"{'TOTAL':<25} {total:>6}")


def generate_all(output_path: Path | None = None):
    global DOCUMENTS

    if output_path is not None:
        DOCUMENTS = output_path

    random.seed(42)
    reset_documents()

    steps = [
        generate_years,
        generate_quarters,
        generate_months,
        generate_areas,
        generate_responsibilities,
        generate_measures,
        generate_targets,
        generate_goals,
        generate_projects,
        generate_experiments,
        generate_procedures,
        generate_tasks,
        generate_people,
        generate_topics,
        generate_events,
        generate_evergreens,
        generate_notes,
    ]
    for step in steps:
        step()

    print_summary()


def parse_args():
    parser = argparse.ArgumentParser(description="Generate the large synthetic Ink fixture.")
    parser.add_argument(
        "--output",
        type=Path,
        default=DEFAULT_DOCUMENTS,
        help=f"Output directory for the generated document fixture (default: {DEFAULT_DOCUMENTS})",
    )
    return parser.parse_args()


if __name__ == "__main__":
    args = parse_args()
    generate_all(args.output.resolve())
