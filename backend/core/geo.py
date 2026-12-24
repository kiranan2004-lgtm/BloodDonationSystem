"""Geospatial distance calculation, coordinate validation, and privacy-preserving rounding helpers."""
import math
from decimal import Decimal
from rest_framework import serializers

from core.constants import KARNATAKA_LOCATIONS, VALID_RADIUS_OPTIONS_KM, normalize_karnataka_district


def haversine_km(lat1, lon1, lat2, lon2) -> float:
    """Compute great-circle distance in kilometres using the Haversine formula."""
    r = 6371.0
    phi1 = math.radians(float(lat1))
    phi2 = math.radians(float(lat2))
    d_phi = math.radians(float(lat2) - float(lat1))
    d_lambda = math.radians(float(lon2) - float(lon1))
    a = (
        math.sin(d_phi / 2) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2) ** 2
    )
    c = 2 * math.atan2(math.sqrt(min(1.0, max(0.0, a))), math.sqrt(max(0.0, 1.0 - a)))
    return round(r * c, 2)


def round_approximate_coord(value, decimals: int = 2):
    """
    Round coordinates to ~1.1 km resolution for public donor discovery maps so exact home
    locations are never exposed while preserving city/locality area visualization.
    """
    if value is None:
        return None
    return float(round(Decimal(str(value)), decimals))


def validate_coordinates_and_radius(
    latitude_raw,
    longitude_raw,
    radius_raw=None,
    *,
    require_coords: bool = False,
    allow_all_radius: bool = True,
):
    """
    Validate latitude, longitude, and radius query parameters cleanly.
    Returns (lat: float | None, lon: float | None, radius_km: float | None).
    """
    lat = None
    lon = None
    has_lat = latitude_raw not in (None, '')
    has_lon = longitude_raw not in (None, '')

    if has_lat != has_lon:
        raise serializers.ValidationError({'coordinates': 'Both latitude and longitude must be provided together.'})

    if has_lat and has_lon:
        try:
            lat = float(latitude_raw)
            lon = float(longitude_raw)
        except (TypeError, ValueError) as exc:
            raise serializers.ValidationError({'coordinates': 'Latitude and longitude must be valid numbers.'}) from exc
        if not (-90.0 <= lat <= 90.0) or not (-180.0 <= lon <= 180.0):
            raise serializers.ValidationError(
                {'coordinates': 'Latitude must be between -90 and 90 and longitude between -180 and 180.'}
            )
    elif require_coords:
        raise serializers.ValidationError({'coordinates': 'Valid latitude and longitude coordinates are required.'})

    radius_km = None
    if radius_raw not in (None, ''):
        normalized = str(radius_raw).strip().lower()
        if normalized == 'all':
            if not allow_all_radius:
                raise serializers.ValidationError({'radius': 'Numeric radius in km is required.'})
            radius_km = None
        else:
            try:
                radius_km = float(normalized)
            except ValueError as exc:
                raise serializers.ValidationError({'radius': 'Radius must be a valid number or "all".'}) from exc
            if radius_km <= 0 or radius_km > 1000:
                raise serializers.ValidationError(
                    {'radius': f'Radius must be between 1 and 1000 km (presets: {list(VALID_RADIUS_OPTIONS_KM)}).'}
                )

    return lat, lon, radius_km


def resolve_reference_coordinates(district: str = '', city: str = '', locality: str = '', lat=None, lon=None):
    """Return validated coordinates from explicit lat/lon or resolved Karnataka district/city/locality."""
    if lat is not None and lon is not None:
        return float(lat), float(lon)
    canonical = normalize_karnataka_district(district)
    if canonical:
        d_info = KARNATAKA_LOCATIONS[canonical]
        for needle in (locality, city):
            if needle and needle.strip():
                low = needle.strip().lower()
                for c_name, coords in d_info.get('cities', {}).items():
                    if c_name.lower() == low or low in c_name.lower():
                        return coords
        return d_info['center']
    if city:
        low = city.strip().lower()
        for d_info in KARNATAKA_LOCATIONS.values():
            for c_name, coords in d_info.get('cities', {}).items():
                if c_name.lower() == low:
                    return coords
    return None


def filter_and_sort_by_distance(items, ref_lat, ref_lon, radius_km=None, sort='nearest'):
    """
    Annotate model instances with transient `distance_km` from `(ref_lat, ref_lon)`,
    filter by `radius_km` if provided, and sort `nearest` (default) or `farthest`.
    """
    annotated = []
    for obj in items:
        if ref_lat is not None and ref_lon is not None and obj.latitude is not None and obj.longitude is not None:
            dist = haversine_km(ref_lat, ref_lon, obj.latitude, obj.longitude)
            if radius_km is not None and dist > radius_km:
                continue
            obj.distance_km = dist
        else:
            if radius_km is not None and ref_lat is not None and ref_lon is not None:
                continue
            obj.distance_km = None
        annotated.append(obj)

    if ref_lat is not None and ref_lon is not None:
        reverse_sort = str(sort).strip().lower() == 'farthest'
        annotated.sort(
            key=lambda x: (x.distance_km is None, -(x.distance_km or 0) if reverse_sort else (x.distance_km or 0))
        )
    return annotated
