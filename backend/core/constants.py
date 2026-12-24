"""Shared domain constants, Karnataka 31-district coordinate catalog, and medical safety notices."""

BLOOD_GROUPS = ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')
BLOOD_GROUP_CHOICES = [(bg, bg) for bg in BLOOD_GROUPS]

DEFAULT_STATE = 'Karnataka'
VALID_RADIUS_OPTIONS_KM = (5, 10, 25, 50, 100)

MEDICAL_DISCLAIMER = (
    "LifeLink is a voluntary donor and blood-bank discovery platform operating across Karnataka, India, "
    "and is NOT an emergency medical service. Location proximity and blood-group filtering are preliminary "
    "search aids only and do not establish transfusion compatibility or donor medical eligibility. All donor "
    "screening, cross-matching, and blood transfusions must be conducted by licensed blood banks and qualified "
    "healthcare professionals."
)

# Official 31 Karnataka districts with representative cities/towns/localities and WGS84 coordinates.
KARNATAKA_LOCATIONS = {
    'Bagalkote': {
        'center': (16.1850, 75.6961),
        'cities': {
            'Bagalkote': (16.1850, 75.6961),
            'Jamkhandi': (16.5048, 75.2911),
            'Mudhol': (16.3270, 75.2869),
            'Badami': (15.9200, 75.6804),
            'Ilkal': (15.9598, 76.1190),
        },
    },
    'Ballari': {
        'center': (15.1394, 76.9214),
        'cities': {
            'Ballari': (15.1394, 76.9214),
            'Sandur': (15.0870, 76.5444),
            'Siruguppa': (15.6350, 76.8921),
            'Kampli': (15.4090, 76.6098),
        },
    },
    'Belagavi': {
        'center': (15.8497, 74.4977),
        'cities': {
            'Belagavi': (15.8497, 74.4977),
            'Tilakwadi': (15.8342, 74.5040),
            'Gokak': (16.1695, 74.8239),
            'Athani': (16.7277, 75.0637),
            'Chikkodi': (16.4292, 74.5800),
            'Bailhongal': (15.8147, 74.8632),
        },
    },
    'Bengaluru Rural': {
        'center': (13.2846, 77.6078),
        'cities': {
            'Devanahalli': (13.2465, 77.7115),
            'Doddaballapura': (13.2927, 77.5389),
            'Hosakote': (13.0707, 77.7981),
            'Nelamangala': (13.0994, 77.3937),
        },
    },
    'Bengaluru Urban': {
        'center': (12.9716, 77.5946),
        'cities': {
            'Bengaluru': (12.9716, 77.5946),
            'Indiranagar': (12.9784, 77.6408),
            'Koramangala': (12.9352, 77.6245),
            'Jayanagar': (12.9308, 77.5838),
            'Malleswaram': (13.0055, 77.5692),
            'Whitefield': (12.9698, 77.7500),
            'Yelahanka': (13.1007, 77.5963),
            'Electronic City': (12.8399, 77.6770),
            'Hebbal': (13.0358, 77.5970),
            'Rajajinagar': (12.9982, 77.5530),
            'Banashankari': (12.9255, 77.5468),
            'Kengeri': (12.9077, 77.4852),
        },
    },
    'Bidar': {
        'center': (17.9104, 77.5199),
        'cities': {
            'Bidar': (17.9104, 77.5199),
            'Basavakalyan': (17.8742, 76.9499),
            'Bhalki': (18.0468, 77.2111),
            'Humnabad': (17.7707, 77.1319),
        },
    },
    'Chamarajanagar': {
        'center': (11.9261, 76.9437),
        'cities': {
            'Chamarajanagar': (11.9261, 76.9437),
            'Kollegal': (12.1544, 77.1095),
            'Gundlupet': (11.8108, 76.6897),
            'Yelandur': (12.0544, 77.0320),
        },
    },
    'Chikkaballapura': {
        'center': (13.4355, 77.7315),
        'cities': {
            'Chikkaballapura': (13.4355, 77.7315),
            'Chintamani': (13.4020, 78.0551),
            'Gauribidanur': (13.6114, 77.5170),
            'Sidlaghatta': (13.3887, 77.8617),
        },
    },
    'Chikkamagaluru': {
        'center': (13.3161, 75.7720),
        'cities': {
            'Chikkamagaluru': (13.3161, 75.7720),
            'Kadur': (13.5535, 76.0124),
            'Tarikere': (13.7087, 75.8141),
            'Koppa': (13.5353, 75.3569),
            'Mudigere': (13.1362, 75.6403),
        },
    },
    'Chitradurga': {
        'center': (14.2251, 76.3980),
        'cities': {
            'Chitradurga': (14.2251, 76.3980),
            'Hiriyur': (13.9435, 76.6171),
            'Challakere': (14.3169, 76.6512),
            'Holalkere': (14.0419, 76.1835),
        },
    },
    'Dakshina Kannada': {
        'center': (12.9141, 74.8560),
        'cities': {
            'Mangaluru': (12.9141, 74.8560),
            'Surathkal': (12.9891, 74.7937),
            'Moodabidri': (13.0688, 74.9949),
            'Bantwal': (12.8914, 75.0346),
            'Puttur': (12.7598, 75.2022),
            'Sullia': (12.5646, 75.3908),
        },
    },
    'Davanagere': {
        'center': (14.4644, 75.9218),
        'cities': {
            'Davanagere': (14.4644, 75.9218),
            'Harihara': (14.5147, 75.8056),
            'Channagiri': (14.0273, 75.9255),
            'Honnali': (14.2421, 75.6476),
        },
    },
    'Dharwad': {
        'center': (15.4589, 75.0078),
        'cities': {
            'Hubballi': (15.3647, 75.1240),
            'Dharwad': (15.4589, 75.0078),
            'Kalghatgi': (15.1843, 74.9718),
            'Kundgol': (15.2564, 75.2484),
            'Navalgund': (15.5579, 75.3578),
        },
    },
    'Gadag': {
        'center': (15.4315, 75.6355),
        'cities': {
            'Gadag': (15.4315, 75.6355),
            'Lakshmeshwar': (15.1292, 75.4728),
            'Ron': (15.6987, 75.7351),
            'Mundargi': (15.2073, 75.8856),
        },
    },
    'Hassan': {
        'center': (13.0033, 76.1004),
        'cities': {
            'Hassan': (13.0033, 76.1004),
            'Channarayapatna': (12.9056, 76.3894),
            'Arsikere': (13.3143, 76.2561),
            'Sakleshpur': (12.9442, 75.7866),
            'Belur': (13.1636, 75.8657),
        },
    },
    'Haveri': {
        'center': (14.7951, 75.3991),
        'cities': {
            'Haveri': (14.7951, 75.3991),
            'Ranebennur': (14.6213, 75.6224),
            'Byadgi': (14.6776, 75.4892),
            'Savanur': (14.9721, 75.3358),
        },
    },
    'Kalaburagi': {
        'center': (17.3297, 76.8343),
        'cities': {
            'Kalaburagi': (17.3297, 76.8343),
            'Sedam': (17.1795, 77.2874),
            'Chittapur': (17.1066, 77.0811),
            'Aland': (17.5653, 76.5692),
            'Jewargi': (17.0180, 76.7749),
        },
    },
    'Kodagu': {
        'center': (12.4244, 75.7382),
        'cities': {
            'Madikeri': (12.4244, 75.7382),
            'Kushalnagar': (12.4596, 75.9598),
            'Virajpet': (12.1956, 75.8035),
            'Somwarpet': (12.5968, 75.8498),
        },
    },
    'Kolar': {
        'center': (13.1362, 78.1291),
        'cities': {
            'Kolar': (13.1362, 78.1291),
            'Bangarapet': (12.9912, 78.1774),
            'KGF (Robertsonpet)': (12.9616, 78.2683),
            'Malur': (13.0033, 77.9383),
            'Mulbagal': (13.1666, 78.3958),
        },
    },
    'Koppal': {
        'center': (15.3505, 76.1548),
        'cities': {
            'Koppal': (15.3505, 76.1548),
            'Gangavathi': (15.4319, 76.5280),
            'Kushtagi': (15.7544, 76.1973),
            'Yelburga': (15.6197, 76.0133),
        },
    },
    'Mandya': {
        'center': (12.5218, 76.8951),
        'cities': {
            'Mandya': (12.5218, 76.8951),
            'Maddur': (12.5844, 77.0439),
            'Srirangapatna': (12.4216, 76.6937),
            'Malavalli': (12.3853, 77.0566),
            'Pandavapura': (12.4959, 76.6699),
        },
    },
    'Mysuru': {
        'center': (12.2958, 76.6394),
        'cities': {
            'Mysuru': (12.2958, 76.6394),
            'Kuvempunagar': (12.2881, 76.6258),
            'Vijayanagar': (12.3338, 76.6184),
            'Nanjangud': (12.1190, 76.6808),
            'Hunsur': (12.3075, 76.2885),
            'T. Narasipura': (12.2089, 76.9016),
        },
    },
    'Raichur': {
        'center': (16.2120, 77.3439),
        'cities': {
            'Raichur': (16.2120, 77.3439),
            'Sindhanur': (15.7745, 76.7568),
            'Manvi': (15.9937, 77.0475),
            'Lingasugur': (16.1583, 76.5204),
        },
    },
    'Ramanagara': {
        'center': (12.7209, 77.2799),
        'cities': {
            'Ramanagara': (12.7209, 77.2799),
            'Channapatna': (12.6518, 77.2067),
            'Kanakapura': (12.5462, 77.4199),
            'Magadi': (12.9571, 77.2244),
        },
    },
    'Shivamogga': {
        'center': (13.9299, 75.5681),
        'cities': {
            'Shivamogga': (13.9299, 75.5681),
            'Bhadravati': (13.8485, 75.7050),
            'Sagara': (14.1670, 75.0290),
            'Shikaripura': (14.2699, 75.3574),
            'Thirthahalli': (13.6889, 75.2449),
        },
    },
    'Tumakuru': {
        'center': (13.3379, 77.1173),
        'cities': {
            'Tumakuru': (13.3379, 77.1173),
            'Sira': (13.7417, 76.9044),
            'Tiptur': (13.2569, 76.4777),
            'Kunigal': (13.0235, 77.0252),
            'Madhugiri': (13.6612, 77.2116),
        },
    },
    'Udupi': {
        'center': (13.3409, 74.7421),
        'cities': {
            'Udupi': (13.3409, 74.7421),
            'Manipal': (13.3525, 74.7868),
            'Kundapura': (13.6316, 74.6900),
            'Karkala': (13.2156, 74.9960),
        },
    },
    'Uttara Kannada': {
        'center': (14.8090, 74.1303),
        'cities': {
            'Karwar': (14.8090, 74.1303),
            'Sirsi': (14.6196, 74.8354),
            'Dandeli': (15.2528, 74.6177),
            'Kumta': (14.4284, 74.4184),
            'Bhatkal': (13.9979, 74.5446),
        },
    },
    'Vijayapura': {
        'center': (16.8302, 75.7100),
        'cities': {
            'Vijayapura': (16.8302, 75.7100),
            'Indi': (17.1763, 75.9598),
            'Sindagi': (16.9154, 76.2356),
            'Basavana Bagewadi': (16.5754, 75.9660),
        },
    },
    'Vijayanagara': {
        'center': (15.2689, 76.3909),
        'cities': {
            'Hosapete': (15.2689, 76.3909),
            'Hagaribommanahalli': (15.0439, 76.2089),
            'Kudligi': (14.9041, 76.3852),
            'Harapanahalli': (14.7875, 75.9866),
        },
    },
    'Yadgir': {
        'center': (16.7702, 77.1376),
        'cities': {
            'Yadgir': (16.7702, 77.1376),
            'Shahapur': (16.6956, 76.8432),
            'Shorapur': (16.5210, 76.7576),
        },
    },
}

KARNATAKA_DISTRICTS = tuple(KARNATAKA_LOCATIONS.keys())
KARNATAKA_DISTRICT_CHOICES = [(d, d) for d in KARNATAKA_DISTRICTS]

# Kept as Karnataka-only alias for internal helpers.
INDIAN_LOCATIONS = {DEFAULT_STATE: KARNATAKA_LOCATIONS}


def normalize_karnataka_district(district: str) -> str | None:
    """Return canonical Karnataka district name (case-insensitive), or None if not in the 31 districts."""
    if not district:
        return None
    target = district.strip().lower()
    for canonical in KARNATAKA_DISTRICTS:
        if canonical.lower() == target:
            return canonical
    return None


def resolve_coordinates(state_or_district: str = '', district: str = '', city: str = '', locality: str = ''):
    """
    Return (latitude, longitude) tuple for a Karnataka district/city/locality or None.
    Supports both resolve_coordinates(district='Bengaluru Urban', city='Indiranagar') and
    the legacy 3-argument signature resolve_coordinates(state, district, city).
    """
    # Support legacy call pattern where first argument was state ('Karnataka' or '')
    if state_or_district and state_or_district.strip().lower() == 'karnataka':
        effective_district = district
    elif normalize_karnataka_district(state_or_district) and not district:
        effective_district = state_or_district
    else:
        effective_district = district or state_or_district

    canonical_district = normalize_karnataka_district(effective_district)

    # 1. Match locality or city within the specified Karnataka district first
    search_names = [n.strip().lower() for n in (locality, city) if n and n.strip()]
    if canonical_district:
        d_info = KARNATAKA_LOCATIONS[canonical_district]
        cities_map = d_info.get('cities', {})
        for needle in search_names:
            for c_name, coords in cities_map.items():
                if c_name.lower() == needle:
                    return coords
            for c_name, coords in cities_map.items():
                if needle in c_name.lower() or c_name.lower() in needle:
                    return coords
        return d_info['center']

    # 2. Match city/locality across all Karnataka districts if district wasn't supplied
    for needle in search_names:
        for d_info in KARNATAKA_LOCATIONS.values():
            for c_name, coords in d_info.get('cities', {}).items():
                if c_name.lower() == needle:
                    return coords

    return None
