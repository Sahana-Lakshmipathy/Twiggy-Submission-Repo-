"""Distance, travel time and delivery ETA."""

import math

SPEED_KMPH = 20
MAX_DELIVERY_KM = 20
EARTH_RADIUS_KM = 6371

# Default drop-off point per city: the mean position of its restaurants in the dataset.
CITY_CENTRES = {
    "Bengaluru": (12.968, 77.5871),
    "Chennai": (13.0689, 80.2747),
    "Delhi": (28.6225, 77.2146),
    "Hyderabad": (17.3892, 78.4804),
    "Mumbai": (19.059, 72.8782),
    "Pune": (18.5116, 73.8745),
}


def distance_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Great-circle distance (haversine)."""
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    a = (
        math.sin((phi2 - phi1) / 2) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(math.radians(lng2 - lng1) / 2) ** 2
    )
    return 2 * EARTH_RADIUS_KM * math.asin(math.sqrt(a))


def eta_minutes(prep_minutes: int, km: float) -> int:
    return prep_minutes + math.ceil(km / SPEED_KMPH * 60)


def can_deliver(km: float) -> bool:
    return km <= MAX_DELIVERY_KM
