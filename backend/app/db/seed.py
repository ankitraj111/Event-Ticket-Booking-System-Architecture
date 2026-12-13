from dataclasses import dataclass, replace
from datetime import timedelta
from decimal import Decimal
from uuid import uuid4

from sqlalchemy.orm import Session

from app.core.clock import Clock, SystemClock
from app.core.config import Settings, get_settings
from app.core.security import Argon2PasswordHasher, PasswordHasher
from app.db.session import get_session_factory
from app.modules.auth.domain import User, UserRole
from app.modules.auth.repository import SqlAlchemyUserRepository
from app.modules.events.domain import Event, EventCategory
from app.modules.events.repository import SqlAlchemyEventRepository


@dataclass(frozen=True)
class CityMeta:
    name: str
    country: str
    currency: str
    lat: float
    lng: float


CITIES: dict[str, CityMeta] = {
    "Mumbai": CityMeta("Mumbai", "India", "INR", 19.0760, 72.8777),
    "Delhi": CityMeta("Delhi", "India", "INR", 28.6139, 77.2090),
    "Bangalore": CityMeta("Bangalore", "India", "INR", 12.9716, 77.5946),
    "Ahmedabad": CityMeta("Ahmedabad", "India", "INR", 23.0225, 72.5714),
    "New York": CityMeta("New York", "United States", "USD", 40.7128, -74.0060),
    "London": CityMeta("London", "United Kingdom", "GBP", 51.5072, -0.1276),
    "Dubai": CityMeta("Dubai", "UAE", "AED", 25.2048, 55.2708),
    "Singapore": CityMeta("Singapore", "Singapore", "USD", 1.3521, 103.8198),
    "Sydney": CityMeta("Sydney", "Australia", "USD", -33.8688, 151.2093),
    "Berlin": CityMeta("Berlin", "Germany", "USD", 52.5200, 13.4050),
    "Paris": CityMeta("Paris", "France", "USD", 48.8566, 2.3522),
    "Toronto": CityMeta("Toronto", "Canada", "USD", 43.6532, -79.3832),
}

ORGANIZERS: tuple[str, ...] = (
    "StagePass Live",
    "EchoWave Productions",
    "LaughCraft Collective",
    "UrbanPulse Nights",
    "DevGuild Global",
    "SpiceRoute Curators",
    "StrideNation Athletics",
    "Canvas & Clay Studio",
    "MetroKids Labs",
    "Horizon Cultural House",
)

TYPE_BANNER_MAP: dict[str, str] = {
    "Music": "/images/concert.jpg",
    "Comedy": "/images/comedy.jpg",
    "Parties": "/images/party.jpg",
    "Workshops": "/images/workshop.jpg",
    "Food & Drink": "/images/food.jpg",
    "Sports": "/images/sports.jpg",
    "Business": "/images/conference.jpg",
    "Festivals": "/images/other.jpg",
    "Art": "/images/art.jpg",
    "Kids": "/images/kids.jpg",
    "Tech Meetups": "/images/conference.jpg",
    "Free Events": "/images/other.jpg",
}


def seed_admin(
    session: Session,
    *,
    settings: Settings | None = None,
    hasher: PasswordHasher | None = None,
    clock: Clock | None = None,
) -> User:
    """Create the initial ADMIN account if it does not already exist."""
    cfg = settings or get_settings()
    pw_hasher = hasher or Argon2PasswordHasher()
    clk = clock or SystemClock()
    repo = SqlAlchemyUserRepository(session)

    normalized_email = cfg.admin_email.strip().lower()
    existing = repo.get_by_email(normalized_email)
    if existing is not None:
        return existing

    admin = User(
        id=uuid4(),
        name=cfg.admin_name.strip(),
        email=normalized_email,
        password_hash=pw_hasher.hash(cfg.admin_password),
        role=UserRole.ADMIN,
        created_at=clk.now(),
    )
    return repo.create(admin)


def seed_demo_user(
    session: Session,
    *,
    hasher: PasswordHasher | None = None,
    clock: Clock | None = None,
) -> User:
    """Create a standard demo USER account idempotently for preview/testing."""
    pw_hasher = hasher or Argon2PasswordHasher()
    clk = clock or SystemClock()
    repo = SqlAlchemyUserRepository(session)

    demo_email = "demo@example.com"
    existing = repo.get_by_email(demo_email)
    if existing is not None:
        return existing

    demo = User(
        id=uuid4(),
        name="Demo User",
        email=demo_email,
        password_hash=pw_hasher.hash("Password123!"),
        role=UserRole.USER,
        created_at=clk.now(),
    )
    return repo.create(demo)


def _build_seed_catalogue() -> list[
    tuple[str, str, str, str, EventCategory, str, float, str, int, int]
]:
    """Return 60 curated global events across 12 cities and 12 event types."""
    # (code, name, city, venue, category, event_type, offset_hours, price, total_seats, interested)
    return [
        # Flagship 4 (preserving original codes)
        (
            "JAZZ-2027",
            "Midnight Jazz Collective",
            "Mumbai",
            "Blue Note Hall, Bandra",
            EventCategory.CONCERT,
            "Music",
            4,
            "499.00",
            120,
            642,
        ),
        (
            "PYCON-2027",
            "Python & FastAPI Summit",
            "Bangalore",
            "Metro Convention Center",
            EventCategory.CONFERENCE,
            "Tech Meetups",
            36,
            "1499.00",
            300,
            914,
        ),
        (
            "DERBY-2027",
            "City Championship Finals",
            "Delhi",
            "National Arena, Dwarka",
            EventCategory.SPORTS,
            "Sports",
            72,
            "799.00",
            500,
            1280,
        ),
        (
            "HAMLET-2027",
            "Hamlet Modern Staging",
            "London",
            "Royal Playhouse, West End",
            EventCategory.THEATRE,
            "Art",
            120,
            "45.00",
            180,
            526,
        ),
        # Mumbai (5 total)
        (
            "MUM-COM-01",
            "Late Night Stand-Up Mic",
            "Mumbai",
            "Habitat Club, Khar",
            EventCategory.THEATRE,
            "Comedy",
            5,
            "399.00",
            90,
            488,
        ),
        (
            "MUM-PAR-02",
            "Skyline Sundowner House Rave",
            "Mumbai",
            "Aer Lounge, Worli",
            EventCategory.CONCERT,
            "Parties",
            28,
            "1299.00",
            220,
            815,
        ),
        (
            "MUM-FOO-03",
            "Coastal Street Food & Craft Fest",
            "Mumbai",
            "Jio World Garden, BKC",
            EventCategory.OTHER,
            "Food & Drink",
            96,
            "0.00",
            600,
            1140,
        ),
        (
            "MUM-WRK-04",
            "Artisan Pour-Over Coffee Lab",
            "Mumbai",
            "Subko Roastery, Colaba",
            EventCategory.WORKSHOP,
            "Workshops",
            144,
            "850.00",
            35,
            240,
        ),
        # Delhi (5 total)
        (
            "DEL-COM-01",
            "Hinglish Crowdwork Special",
            "Delhi",
            "Canvas Laugh Club, Saket",
            EventCategory.THEATRE,
            "Comedy",
            6,
            "499.00",
            110,
            560,
        ),
        (
            "DEL-FES-02",
            "Sufi & Folk Courtyard Nights",
            "Delhi",
            "Sunder Nursery Amphitheatre",
            EventCategory.OTHER,
            "Festivals",
            52,
            "699.00",
            400,
            980,
        ),
        (
            "DEL-ART-03",
            "Modern Sculptors Open Gallery",
            "Delhi",
            "Kiran Nadar Museum, Noida",
            EventCategory.THEATRE,
            "Art",
            168,
            "0.00",
            250,
            390,
        ),
        (
            "DEL-BIZ-04",
            "D2C Founders Growth Forum",
            "Delhi",
            "The Lalit Ballroom, CP",
            EventCategory.CONFERENCE,
            "Business",
            240,
            "1999.00",
            200,
            445,
        ),
        # Bangalore (5 total)
        (
            "BLR-TEC-01",
            "AI Agents & RAG Live Hacknight",
            "Bangalore",
            "91springboard, Koramangala",
            EventCategory.CONFERENCE,
            "Tech Meetups",
            7,
            "0.00",
            160,
            790,
        ),
        (
            "BLR-PAR-02",
            "Indie Electronic Roof Session",
            "Bangalore",
            "Skydeck, MG Road",
            EventCategory.CONCERT,
            "Parties",
            54,
            "999.00",
            180,
            610,
        ),
        (
            "BLR-FOO-03",
            "Microbrewery & Ramen Trail",
            "Bangalore",
            "Indiranagar Taproom Alley",
            EventCategory.OTHER,
            "Food & Drink",
            110,
            "750.00",
            140,
            520,
        ),
        (
            "BLR-KID-04",
            "Young Robotics Makers Fair",
            "Bangalore",
            "Visvesvaraya Science Courtyard",
            EventCategory.WORKSHOP,
            "Kids",
            192,
            "350.00",
            80,
            315,
        ),
        # Ahmedabad (5 total)
        (
            "AMD-FES-01",
            "Sabarmati Garba & Folk Carnival",
            "Ahmedabad",
            "Riverfront Event Ground",
            EventCategory.OTHER,
            "Festivals",
            30,
            "299.00",
            800,
            1420,
        ),
        (
            "AMD-FOO-02",
            "Midnight Khau Galli Food Tour",
            "Ahmedabad",
            "Manek Chowk Heritage Walk",
            EventCategory.OTHER,
            "Food & Drink",
            8,
            "0.00",
            120,
            670,
        ),
        (
            "AMD-WRK-03",
            "Block Printing & Textile Craft",
            "Ahmedabad",
            "Calico Heritage Studio",
            EventCategory.WORKSHOP,
            "Workshops",
            150,
            "650.00",
            40,
            210,
        ),
        (
            "AMD-SPO-04",
            "Sunrise 10K Riverfront Run",
            "Ahmedabad",
            "Atal Bridge Plaza",
            EventCategory.SPORTS,
            "Sports",
            216,
            "499.00",
            450,
            880,
        ),
        (
            "AMD-BIZ-05",
            "Gujarat SaaS & Angels Summit",
            "Ahmedabad",
            "IIM Venture Hall",
            EventCategory.CONFERENCE,
            "Business",
            336,
            "1200.00",
            220,
            430,
        ),
        # New York (5 total)
        (
            "NYC-MUS-01",
            "Brooklyn Indie Vinyl Live Set",
            "New York",
            "Rough Trade Bowery",
            EventCategory.CONCERT,
            "Music",
            10,
            "35.00",
            180,
            740,
        ),
        (
            "NYC-COM-02",
            "Greenwich Village Late Comedy",
            "New York",
            "Cellar Stage, MacDougal St",
            EventCategory.THEATRE,
            "Comedy",
            34,
            "28.00",
            110,
            625,
        ),
        (
            "NYC-ART-03",
            "SoHo Neon Pop-Up Exhibition",
            "New York",
            "Mercer Street Loft",
            EventCategory.THEATRE,
            "Art",
            140,
            "0.00",
            300,
            512,
        ),
        (
            "NYC-TEC-04",
            "NYC Systems & Cloud Meetup",
            "New York",
            "Flatiron Tech Loft",
            EventCategory.CONFERENCE,
            "Tech Meetups",
            260,
            "0.00",
            150,
            498,
        ),
        (
            "NYC-KID-05",
            "Central Park Giant Bubble Fiesta",
            "New York",
            "Sheep Meadow South",
            EventCategory.OTHER,
            "Kids",
            310,
            "15.00",
            240,
            384,
        ),
        # London (5 total)
        (
            "LON-PAR-01",
            "Thames Midnight Techno Cruise",
            "London",
            "Temple Pier Deck",
            EventCategory.CONCERT,
            "Parties",
            12,
            "42.00",
            200,
            860,
        ),
        (
            "LON-FOO-02",
            "Borough Artisan Cheese & Wine",
            "London",
            "Southwark Tasting Vaults",
            EventCategory.OTHER,
            "Food & Drink",
            80,
            "38.00",
            90,
            470,
        ),
        (
            "LON-SPO-03",
            "Hyde Park Dawn 5K Sprint",
            "London",
            "Serpentine Boathouse",
            EventCategory.SPORTS,
            "Sports",
            190,
            "18.00",
            350,
            540,
        ),
        (
            "LON-WRK-04",
            "Analog Film Street Photography",
            "London",
            "Shoreditch Darkroom Co.",
            EventCategory.WORKSHOP,
            "Workshops",
            290,
            "55.00",
            25,
            295,
        ),
        # Dubai (5 total)
        (
            "DXB-PAR-01",
            "Marina Yacht Sunset DJ Night",
            "Dubai",
            "Dubai Harbour Pier 7",
            EventCategory.CONCERT,
            "Parties",
            14,
            "180.00",
            150,
            920,
        ),
        (
            "DXB-BIZ-02",
            "MENA Fintech & AI Forum",
            "Dubai",
            "DIFC Gate Village Hall",
            EventCategory.CONFERENCE,
            "Business",
            100,
            "250.00",
            260,
            610,
        ),
        (
            "DXB-FOO-03",
            "Alserkal Spice & Street Market",
            "Dubai",
            "Alserkal Avenue Yard",
            EventCategory.OTHER,
            "Food & Drink",
            170,
            "0.00",
            450,
            780,
        ),
        (
            "DXB-FES-04",
            "Desert Stargazing & Oud Night",
            "Dubai",
            "Al Qudra Dune Camp",
            EventCategory.OTHER,
            "Festivals",
            280,
            "140.00",
            120,
            690,
        ),
        (
            "DXB-KID-05",
            "Future Makers STEM Carnival",
            "Dubai",
            "Kite Beach Pavilion",
            EventCategory.WORKSHOP,
            "Kids",
            400,
            "65.00",
            100,
            340,
        ),
        # Singapore (5 total)
        (
            "SIN-TEC-01",
            "APAC Rust & Distributed Systems",
            "Singapore",
            "One-North Fusionopolis",
            EventCategory.CONFERENCE,
            "Tech Meetups",
            16,
            "25.00",
            180,
            530,
        ),
        (
            "SIN-FOO-02",
            "Hawker Heritage Night Market",
            "Singapore",
            "Clarke Quay Promenade",
            EventCategory.OTHER,
            "Food & Drink",
            66,
            "0.00",
            500,
            960,
        ),
        (
            "SIN-ART-03",
            "Marina Light & Kinetic Art Show",
            "Singapore",
            "ArtScience Waterfront",
            EventCategory.THEATRE,
            "Art",
            210,
            "32.00",
            220,
            640,
        ),
        (
            "SIN-MUS-04",
            "Acoustic Rooftop Sessions",
            "Singapore",
            "Esplanade Roof Terrace",
            EventCategory.CONCERT,
            "Music",
            360,
            "29.00",
            140,
            415,
        ),
        (
            "SIN-WRK-05",
            "Matcha & Ceramic Wheel Studio",
            "Singapore",
            "Tiong Bahru Clay House",
            EventCategory.WORKSHOP,
            "Workshops",
            480,
            "48.00",
            24,
            275,
        ),
        # Sydney (5 total)
        (
            "SYD-SPO-01",
            "Bondi Sunrise Surf & Yoga",
            "Sydney",
            "Bondi Pavilion Lawn",
            EventCategory.SPORTS,
            "Sports",
            18,
            "0.00",
            150,
            580,
        ),
        (
            "SYD-MUS-02",
            "Harbour Sunset Brass Collective",
            "Sydney",
            "Barangaroo Cutaway",
            EventCategory.CONCERT,
            "Music",
            90,
            "49.00",
            220,
            610,
        ),
        (
            "SYD-COM-03",
            "Surry Hills Comedy Showcase",
            "Sydney",
            "Crown St Comedy Loft",
            EventCategory.THEATRE,
            "Comedy",
            200,
            "30.00",
            95,
            390,
        ),
        (
            "SYD-FES-04",
            "Spring Twilight Lantern Fair",
            "Sydney",
            "Darling Quarter Green",
            EventCategory.OTHER,
            "Festivals",
            340,
            "18.00",
            400,
            720,
        ),
        (
            "SYD-WRK-05",
            "Sourdough & Fermentation Lab",
            "Sydney",
            "Marrickville Bakehouse",
            EventCategory.WORKSHOP,
            "Workshops",
            520,
            "65.00",
            28,
            240,
        ),
        # Berlin (5 total)
        (
            "BER-PAR-01",
            "Kreuzberg Warehouse Electronica",
            "Berlin",
            "Kraftwerk Annex",
            EventCategory.CONCERT,
            "Parties",
            20,
            "28.00",
            350,
            1050,
        ),
        (
            "BER-ART-02",
            "Mitte Underground Gallery Hop",
            "Berlin",
            "Auguststrasse Studios",
            EventCategory.THEATRE,
            "Art",
            112,
            "0.00",
            260,
            485,
        ),
        (
            "BER-TEC-03",
            "Open Source AI Builders Night",
            "Berlin",
            "Factory Berlin Campus",
            EventCategory.CONFERENCE,
            "Tech Meetups",
            250,
            "0.00",
            200,
            640,
        ),
        (
            "BER-FOO-04",
            "Markthalle Nine Street Feast",
            "Berlin",
            "Eisenbahnstrasse Hall",
            EventCategory.OTHER,
            "Food & Drink",
            380,
            "15.00",
            320,
            570,
        ),
        (
            "BER-SPO-05",
            "Tempelhof Twilight Roller Run",
            "Berlin",
            "Tempelhofer Feld Runway",
            EventCategory.SPORTS,
            "Sports",
            600,
            "12.00",
            400,
            510,
        ),
        # Paris (5 total)
        (
            "PAR-ART-01",
            "Montmartre Sketch & Wine Soiree",
            "Paris",
            "Place du Tertre Atelier",
            EventCategory.WORKSHOP,
            "Art",
            22,
            "40.00",
            60,
            460,
        ),
        (
            "PAR-MUS-02",
            "Left Bank Quartet Night",
            "Paris",
            "Saint-Germain Cellar",
            EventCategory.CONCERT,
            "Music",
            104,
            "45.00",
            110,
            595,
        ),
        (
            "PAR-FOO-03",
            "Patisserie & Espresso Tasting",
            "Paris",
            "Le Marais Conservatory",
            EventCategory.OTHER,
            "Food & Drink",
            270,
            "52.00",
            70,
            420,
        ),
        (
            "PAR-BIZ-04",
            "Station F Founders Fireside",
            "Paris",
            "Halle Freyssinet",
            EventCategory.CONFERENCE,
            "Business",
            430,
            "0.00",
            280,
            680,
        ),
        (
            "PAR-KID-05",
            "Jardin Marionette & Craft Day",
            "Paris",
            "Luxembourg Theatre Lawn",
            EventCategory.THEATRE,
            "Kids",
            720,
            "14.00",
            160,
            310,
        ),
        # Toronto (5 total)
        (
            "TOR-COM-01",
            "Queen West Stand-Up Clash",
            "Toronto",
            "Second City Mainstage",
            EventCategory.THEATRE,
            "Comedy",
            24,
            "26.00",
            140,
            520,
        ),
        (
            "TOR-FES-02",
            "Distillery Winter Lights Bazaar",
            "Toronto",
            "Trinity Courtyard",
            EventCategory.OTHER,
            "Festivals",
            130,
            "0.00",
            550,
            890,
        ),
        (
            "TOR-SPO-03",
            "Lakeshore Midnight Bike Ride",
            "Toronto",
            "Harbourfront Centre",
            EventCategory.SPORTS,
            "Sports",
            320,
            "15.00",
            300,
            470,
        ),
        (
            "TOR-TEC-04",
            "Toronto Full-Stack & Cloud Conf",
            "Toronto",
            "MaRS Discovery Atrium",
            EventCategory.CONFERENCE,
            "Tech Meetups",
            560,
            "59.00",
            240,
            635,
        ),
        (
            "TOR-PAR-05",
            "King West Neon Loft Afterhours",
            "Toronto",
            "Spadina Skyloft",
            EventCategory.CONCERT,
            "Parties",
            840,
            "34.00",
            180,
            545,
        ),
    ]


def seed_sample_events(session: Session, *, clock: Clock | None = None) -> list[Event]:
    """Create or enrich 60 sample upcoming events across 12 global cities idempotently."""
    clk = clock or SystemClock()
    now = clk.now()
    repo = SqlAlchemyEventRepository(session)

    catalogue = _build_seed_catalogue()
    result: list[Event] = []
    for idx, (
        code,
        name,
        city_name,
        venue,
        category,
        event_type,
        offset_hours,
        price,
        seats,
        interested,
    ) in enumerate(catalogue):
        city = CITIES[city_name]
        organizer = ORGANIZERS[idx % len(ORGANIZERS)]
        banner = TYPE_BANNER_MAP.get(event_type, "/images/other.jpg")
        # Spread subtle lat/lng offsets per venue inside each city for map pins.
        lat = round(city.lat + ((idx % 5) - 2) * 0.012, 5)
        lng = round(city.lng + (((idx // 3) % 5) - 2) * 0.014, 5)
        tags = f"{event_type},{category.value.title()},{city.name}"
        if Decimal(price) == Decimal("0.00"):
            tags += ",Free"
        description = (
            f"Experience {name} live at {venue} in {city.name}, curated by {organizer}. "
            "Verified QR entry and zero-oversell seat booking included."
        )

        existing = repo.get_by_code(code)
        if existing is not None:
            if not existing.description or not existing.event_type:
                enriched = replace(
                    existing,
                    city=city.name,
                    country=city.country,
                    latitude=lat,
                    longitude=lng,
                    description=description,
                    event_type=event_type,
                    tags=tags,
                    banner_url=banner,
                    organizer_name=organizer,
                    interested_count=max(existing.interested_count, interested),
                    currency=city.currency,
                )
                result.append(repo.update(enriched))
            else:
                result.append(existing)
            continue

        event = Event(
            id=uuid4(),
            code=code,
            name=name,
            venue=venue,
            category=category,
            starts_at=now + timedelta(hours=offset_hours),
            ticket_price=Decimal(price),
            total_seats=seats,
            seats_available=seats,
            created_at=now,
            updated_at=now,
            city=city.name,
            country=city.country,
            latitude=lat,
            longitude=lng,
            description=description,
            event_type=event_type,
            tags=tags,
            banner_url=banner,
            organizer_name=organizer,
            interested_count=interested,
            currency=city.currency,
        )
        result.append(repo.create(event))
    return result


def main() -> None:
    session_factory = get_session_factory()
    with session_factory() as session:
        admin = seed_admin(session)
        demo_user = seed_demo_user(session)
        events = seed_sample_events(session)
        print(
            f"Seeded admin: {admin.email} ({admin.role}), "
            f"demo user: {demo_user.email} ({demo_user.role}), "
            f"{len(events)} sample events across {len(CITIES)} cities"
        )


if __name__ == "__main__":
    main()
