"""Public Karnataka district & location lookup and API health endpoints."""
from django.db import connection
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from core.constants import (
    DEFAULT_STATE,
    KARNATAKA_DISTRICTS,
    KARNATAKA_LOCATIONS,
    VALID_RADIUS_OPTIONS_KM,
    normalize_karnataka_district,
)


class ApiRootHealthView(APIView):
    """Lightweight health & API index endpoint for local startup checks."""

    permission_classes = [permissions.AllowAny]
    throttle_classes = []

    def get(self, request):
        db_vendor = 'unknown'
        db_connected = False
        try:
            connection.ensure_connection()
            db_vendor = connection.vendor
            db_connected = True
        except Exception:
            db_connected = False

        return Response(
            {
                'service': 'LifeLink Karnataka API',
                'status': 'ok' if db_connected else 'degraded',
                'database': db_vendor,
                'database_connected': db_connected,
                'admin_url': '/admin/',
                'endpoints': {
                    'auth': '/api/auth/',
                    'districts': '/api/districts/',
                    'locations_search': '/api/locations/search/',
                    'donors': '/api/donors/',
                    'blood_banks': '/api/blood-banks/',
                    'requests': '/api/requests/',
                    'communications': '/api/communications/',
                    'notifications': '/api/notifications/',
                },
            },
            status=status.HTTP_200_OK if db_connected else status.HTTP_503_SERVICE_UNAVAILABLE,
        )


class KarnatakaDistrictListView(APIView):
    """Return all 31 official Karnataka districts with coordinates and cities/towns."""

    permission_classes = [permissions.AllowAny]

    def get(self, request):
        districts_payload = [
            {
                'name': district,
                'state': DEFAULT_STATE,
                'latitude': info['center'][0],
                'longitude': info['center'][1],
                'cities': [
                    {'name': c_name, 'latitude': coords[0], 'longitude': coords[1]}
                    for c_name, coords in info.get('cities', {}).items()
                ],
            }
            for district, info in KARNATAKA_LOCATIONS.items()
        ]
        return Response({
            'state': DEFAULT_STATE,
            'count': len(KARNATAKA_DISTRICTS),
            'radius_options_km': list(VALID_RADIUS_OPTIONS_KM),
            'districts': districts_payload,
        })


class KarnatakaLocationSearchView(APIView):
    """Search Karnataka districts, cities/towns, and localities by district, city, or free-text query."""

    permission_classes = [permissions.AllowAny]

    def get(self, request):
        district_param = request.query_params.get('district', '').strip()
        city_param = request.query_params.get('city', '').strip()
        query = request.query_params.get('q', '').strip().lower()

        districts_to_scan = KARNATAKA_DISTRICTS
        if district_param:
            canonical = normalize_karnataka_district(district_param)
            if not canonical:
                return Response(
                    {
                        'detail': f'"{district_param}" is not a valid Karnataka district.',
                        'valid_districts': list(KARNATAKA_DISTRICTS),
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )
            districts_to_scan = (canonical,)

        matches = []
        city_lower = city_param.lower()
        for dist in districts_to_scan:
            info = KARNATAKA_LOCATIONS[dist]
            for c_name, coords in info.get('cities', {}).items():
                if city_lower and city_lower not in c_name.lower():
                    continue
                if query and (query not in c_name.lower() and query not in dist.lower()):
                    continue
                matches.append({
                    'state': DEFAULT_STATE,
                    'district': dist,
                    'city': c_name,
                    'latitude': coords[0],
                    'longitude': coords[1],
                })

        return Response({
            'state': DEFAULT_STATE,
            'count': len(matches),
            'results': matches,
        })
