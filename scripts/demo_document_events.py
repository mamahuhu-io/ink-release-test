"""Date-based fixture events with explicit output and link-format callbacks."""

import random
from datetime import date, timedelta
from demo_document_data import FRIEND_SLUGS, PERSONS, PODCAST_GUESTS, SPONSOR_PERSONS

def quarter_label_for_date(current_date: date) -> str:
    if current_date.month < 4:
        return "1"
    if current_date.month < 7:
        return "2"
    if current_date.month < 10:
        return "3"
    return "4"


def person_name(slug: str) -> str:
    return next((person[1] for person in PERSONS if person[0] == slug), slug)


def in_biweekly_window(current_date: date, start_date: date) -> bool:
    return (current_date - start_date).days % 14 < 7


class DemoDocumentEvents:
    def __init__(self, write_md, wikilink):
        self._write_md = write_md
        self._wikilink = wikilink
        self._weekday_event_generators = {
            0: self.generate_team_sync_event,
            1: self.generate_cycling_interval_event,
            2: self.generate_wednesday_event,
            3: self.generate_cycling_endurance_event,
            4: self.generate_friday_workout_or_sponsor_event,
            5: self.generate_long_ride_event,
            6: self.generate_sunday_event,
        }


    def write_event(
        self,
        slug_prefix: str,
        title: str,
        current_date: date,
        tags: list[str],
        body: str,
        related: list[str] | None = None,
    ):
        day_slug = current_date.isoformat()
        fields = {
            "aliases": [f"{title} — {day_slug}"],
            "Is A": "Event",
            "Date": day_slug,
            "Belongs to": self._wikilink(current_date.strftime("%Y-%m")),
        }
        if related is not None:
            fields["Related to"] = related
        fields["Tags"] = tags
        self._write_md("event", f"{slug_prefix}-{day_slug}", fields, f"# {title} — {day_slug}\n{body}")


    def generate_team_sync_event(self, current_date: date) -> int:
        team = [self._wikilink("person-matteo-cellini"), self._wikilink("person-paco-furiani")]
        if current_date >= date(2024, 4, 1):
            team.append(self._wikilink("person-sara-ricci"))
        self.write_event(
            "event-team-sync",
            "Team sync",
            current_date,
            ["Work"],
            "Weekly Monday team alignment. Covered priorities, blockers, and sponsor updates.",
            team,
        )
        return 1


    def generate_cycling_interval_event(self, current_date: date) -> int:
        self.write_event(
            "event-cycling",
            "Cycling intervals",
            current_date,
            ["Health", "Sport"],
            "60-min interval session. 4x8min at threshold power.",
            [self._wikilink("person-luca-rossi")],
        )
        return 1


    def generate_wednesday_event(self, current_date: date) -> int:
        if in_biweekly_window(current_date, date(2024, 1, 3)):
            self.write_event(
                "event-gym",
                "Gym",
                current_date,
                ["Health"],
                "Strength training. Squat, deadlift, pull-ups. 75 minutes.",
            )
            return 1

        quarter_label = quarter_label_for_date(current_date)
        self.write_event(
            "event-1on1-matteo",
            "1:1 Matteo",
            current_date,
            ["Work"],
            f"Bi-weekly 1:1. Covered sponsor pipeline and Q{quarter_label} priorities.",
            [self._wikilink("person-matteo-cellini")],
        )
        return 1


    def generate_cycling_endurance_event(self, current_date: date) -> int:
        self.write_event(
            "event-cycling-endurance",
            "Cycling endurance",
            current_date,
            ["Health", "Sport"],
            "90-min endurance ride at zone 2. Avg HR 135.",
        )
        return 1


    def generate_friday_workout_or_sponsor_event(self, current_date: date) -> int:
        if in_biweekly_window(current_date, date(2024, 1, 5)):
            sponsor = random.choice(SPONSOR_PERSONS)
            self.write_event(
                "event-sponsor-call",
                "Sponsor call",
                current_date,
                ["Work"],
                "Sponsor discovery/renewal call. Discussed placement and campaign goals.",
                [self._wikilink(sponsor)],
            )
            return 1

        self.write_event(
            "event-gym-fri",
            "Gym",
            current_date,
            ["Health"],
            "Strength session. Bench press, rows, overhead press. Core work.",
        )
        return 1


    def generate_long_ride_event(self, current_date: date) -> int:
        relations = [self._wikilink("person-luca-rossi")]
        ride_note = "Solo long ride."
        if random.random() < 0.4:
            relations = [self._wikilink("person-luca-rossi"), self._wikilink("person-alessandro-ferrari")]
            ride_note = "Long ride with Alessandro."
        distance = random.randint(80, 130)
        elevation = random.randint(800, 2000)
        self.write_event(
            "event-long-ride",
            "Long ride",
            current_date,
            ["Health", "Sport"],
            f"{ride_note} {distance}km, {elevation}m elevation.",
            relations,
        )
        return 1


    def generate_sunday_event(self, current_date: date) -> int:
        if in_biweekly_window(current_date, date(2024, 1, 7)):
            self.write_event(
                "event-reading",
                "Reading session",
                current_date,
                ["Learning"],
                "Sunday morning reading block. 2 hours with coffee.",
            )
            return 1

        self.write_event(
            "event-family-call",
            "Family call",
            current_date,
            ["Personal", "Family"],
            "Sunday family call with Elena and parents.",
            [self._wikilink("person-elena-rossi"), self._wikilink("person-roberto-rossi")],
        )
        return 1


    def generate_regular_weekday_event(self, current_date: date) -> int:
        return self._weekday_event_generators[current_date.weekday()](current_date)


    def generate_monthly_paco_event(self, current_date: date) -> int:
        if current_date.weekday() != 3 or current_date.day > 7:
            return 0
        self.write_event(
            "event-1on1-paco",
            "1:1 Paco",
            current_date,
            ["Work"],
            "Monthly 1:1. Operations review, tooling updates, and process improvements.",
            [self._wikilink("person-paco-furiani")],
        )
        return 1


    def generate_nonna_visit_event(self, current_date: date) -> int:
        if current_date.weekday() != 6 or current_date.day < 24:
            return 0
        self.write_event(
            "event-nonna-visit",
            "Visita dalla Nonna",
            current_date,
            ["Personal", "Family"],
            "Visita mensile alla nonna a Lecco. Pranzo con risotto.",
            [self._wikilink("person-nonna-lucia")],
        )
        return 1


    def generate_podcast_recording_event(self, current_date: date) -> int:
        if current_date.weekday() != 3 or current_date < date(2024, 2, 1):
            return 0
        if not in_biweekly_window(current_date, date(2024, 2, 1)):
            return 0

        guest = random.choice(PODCAST_GUESTS)
        self.write_event(
            "event-podcast-rec",
            "Podcast recording",
            current_date,
            ["Work", "Podcast"],
            f"Recorded episode with {person_name(guest)}. Great conversation.",
            [self._wikilink(guest)],
        )
        return 1


    def generate_dinner_event(self, current_date: date) -> int:
        if current_date.weekday() != 4 or random.random() >= 0.5:
            return 0

        friend = random.choice(FRIEND_SLUGS + ["person-giulia-marchetti"])
        self.write_event(
            "event-dinner",
            "Dinner",
            current_date,
            ["Personal"],
            f"Evening dinner with {person_name(friend)}.",
            [self._wikilink(friend)],
        )
        return 1


    def generate_extra_events(self, current_date: date) -> int:
        return (
            self.generate_monthly_paco_event(current_date)
            + self.generate_nonna_visit_event(current_date)
            + self.generate_podcast_recording_event(current_date)
            + self.generate_dinner_event(current_date)
        )


    def generate_events(self):
        current_date = date(2024, 1, 1)
        end_date = date(2025, 12, 31)
        event_count = 0

        while current_date <= end_date and event_count < 650:
            event_count += self.generate_regular_weekday_event(current_date)
            event_count += self.generate_extra_events(current_date)
            current_date += timedelta(days=1)
