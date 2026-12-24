export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

export const RADIUS_OPTIONS = [
  { value: '5', label: 'Within 5 km' },
  { value: '10', label: 'Within 10 km' },
  { value: '25', label: 'Within 25 km' },
  { value: '50', label: 'Within 50 km' },
  { value: '100', label: 'Within 100 km' },
  { value: 'all', label: 'All Karnataka Districts' },
];

export const KARNATAKA_DISTRICTS = [
  'Bagalkote',
  'Ballari',
  'Belagavi',
  'Bengaluru Rural',
  'Bengaluru Urban',
  'Bidar',
  'Chamarajanagar',
  'Chikkaballapura',
  'Chikkamagaluru',
  'Chitradurga',
  'Dakshina Kannada',
  'Davanagere',
  'Dharwad',
  'Gadag',
  'Hassan',
  'Haveri',
  'Kalaburagi',
  'Kodagu',
  'Kolar',
  'Koppal',
  'Mandya',
  'Mysuru',
  'Raichur',
  'Ramanagara',
  'Shivamogga',
  'Tumakuru',
  'Udupi',
  'Uttara Kannada',
  'Vijayapura',
  'Vijayanagara',
  'Yadgir',
];

export const KARNATAKA_FALLBACK_LOCATIONS = {
  Bagalkote: { center: [16.185, 75.6961], cities: { Bagalkote: [16.185, 75.6961], Jamkhandi: [16.5048, 75.2911], Mudhol: [16.327, 75.2869] } },
  Ballari: { center: [15.1394, 76.9214], cities: { Ballari: [15.1394, 76.9214], Sandur: [15.087, 76.5444] } },
  Belagavi: { center: [15.8497, 74.4977], cities: { Belagavi: [15.8497, 74.4977], Gokak: [16.1695, 74.8239], Chikkodi: [16.4292, 74.58] } },
  'Bengaluru Rural': { center: [13.2846, 77.6078], cities: { Devanahalli: [13.2465, 77.7115], Doddaballapura: [13.2927, 77.5389], Hosakote: [13.0707, 77.7981] } },
  'Bengaluru Urban': {
    center: [12.9716, 77.5946],
    cities: {
      Bengaluru: [12.9716, 77.5946],
      Indiranagar: [12.9784, 77.6408],
      Koramangala: [12.9352, 77.6245],
      Jayanagar: [12.9308, 77.5838],
      Whitefield: [12.9698, 77.75],
      Yelahanka: [13.1007, 77.5963],
    },
  },
  Bidar: { center: [17.9104, 77.5199], cities: { Bidar: [17.9104, 77.5199], Basavakalyan: [17.8742, 76.9499] } },
  Chamarajanagar: { center: [11.9261, 76.9437], cities: { Chamarajanagar: [11.9261, 76.9437], Kollegal: [12.1544, 77.1095] } },
  Chikkaballapura: { center: [13.4355, 77.7315], cities: { Chikkaballapura: [13.4355, 77.7315], Chintamani: [13.402, 78.0551] } },
  Chikkamagaluru: { center: [13.3161, 75.772], cities: { Chikkamagaluru: [13.3161, 75.772], Kadur: [13.5535, 76.0124] } },
  Chitradurga: { center: [14.2251, 76.398], cities: { Chitradurga: [14.2251, 76.398], Hiriyur: [13.9435, 76.6171] } },
  'Dakshina Kannada': { center: [12.9141, 74.856], cities: { Mangaluru: [12.9141, 74.856], Surathkal: [12.9891, 74.7937], Puttur: [12.7598, 75.2022] } },
  Davanagere: { center: [14.4644, 75.9218], cities: { Davanagere: [14.4644, 75.9218], Harihara: [14.5147, 75.8056] } },
  Dharwad: { center: [15.4589, 75.0078], cities: { Hubballi: [15.3647, 75.124], Dharwad: [15.4589, 75.0078] } },
  Gadag: { center: [15.4315, 75.6355], cities: { Gadag: [15.4315, 75.6355] } },
  Hassan: { center: [13.0033, 76.1004], cities: { Hassan: [13.0033, 76.1004], Arsikere: [13.3143, 76.2561] } },
  Haveri: { center: [14.7951, 75.3991], cities: { Haveri: [14.7951, 75.3991], Ranebennur: [14.6213, 75.6224] } },
  Kalaburagi: { center: [17.3297, 76.8343], cities: { Kalaburagi: [17.3297, 76.8343], Sedam: [17.1795, 77.2874] } },
  Kodagu: { center: [12.4244, 75.7382], cities: { Madikeri: [12.4244, 75.7382], Kushalnagar: [12.4596, 75.9598] } },
  Kolar: { center: [13.1362, 78.1291], cities: { Kolar: [13.1362, 78.1291], Bangarapet: [12.9912, 78.1774] } },
  Koppal: { center: [15.3505, 76.1548], cities: { Koppal: [15.3505, 76.1548], Gangavathi: [15.4319, 76.528] } },
  Mandya: { center: [12.5218, 76.8951], cities: { Mandya: [12.5218, 76.8951], Maddur: [12.5844, 77.0439] } },
  Mysuru: { center: [12.2958, 76.6394], cities: { Mysuru: [12.2958, 76.6394], Kuvempunagar: [12.2881, 76.6258], Nanjangud: [12.119, 76.6808] } },
  Raichur: { center: [16.212, 77.3439], cities: { Raichur: [16.212, 77.3439], Sindhanur: [15.7745, 76.7568] } },
  Ramanagara: { center: [12.7209, 77.2799], cities: { Ramanagara: [12.7209, 77.2799], Channapatna: [12.6518, 77.2067], Kanakapura: [12.5462, 77.4199] } },
  Shivamogga: { center: [13.9299, 75.5681], cities: { Shivamogga: [13.9299, 75.5681], Bhadravati: [13.8485, 75.705], Sagara: [14.167, 75.029] } },
  Tumakuru: { center: [13.3379, 77.1173], cities: { Tumakuru: [13.3379, 77.1173], Tiptur: [13.2569, 76.4777] } },
  Udupi: { center: [13.3409, 74.7421], cities: { Udupi: [13.3409, 74.7421], Manipal: [13.3525, 74.7868], Kundapura: [13.6316, 74.69] } },
  'Uttara Kannada': { center: [14.809, 74.1303], cities: { Karwar: [14.809, 74.1303], Sirsi: [14.6196, 74.8354], Dandeli: [15.2528, 74.6177] } },
  Vijayapura: { center: [16.8302, 75.71], cities: { Vijayapura: [16.8302, 75.71], Indi: [17.1763, 75.9598] } },
  Vijayanagara: { center: [15.2689, 76.3909], cities: { Hosapete: [15.2689, 76.3909] } },
  Yadgir: { center: [16.7702, 77.1376], cities: { Yadgir: [16.7702, 77.1376], Shahapur: [16.6956, 76.8432] } },
};

function normalizeMap(locationsMap) {
  if (locationsMap && locationsMap['Bengaluru Urban']?.cities) {
    return locationsMap;
  }
  if (locationsMap && locationsMap.Karnataka?.['Bengaluru Urban']) {
    return locationsMap.Karnataka;
  }
  return KARNATAKA_FALLBACK_LOCATIONS;
}

export function getDistrictsList(locationsMap) {
  const map = normalizeMap(locationsMap);
  const keys = Object.keys(map);
  return keys.length >= 31 ? keys : KARNATAKA_DISTRICTS;
}

export function getCitiesForDistrict(locationsMap, district) {
  const map = normalizeMap(locationsMap);
  return Object.keys(map[district]?.cities || {});
}

export function getCoordinatesForLocation(locationsMap, district, city) {
  const map = normalizeMap(locationsMap);
  if (district && map[district]) {
    if (city && map[district].cities?.[city]) {
      return map[district].cities[city];
    }
    return map[district].center || Object.values(map[district].cities || {})[0] || [12.9716, 77.5946];
  }
  if (city) {
    for (const d of Object.values(map)) {
      if (d.cities?.[city]) return d.cities[city];
    }
  }
  return null;
}

export function formatDistanceKm(distanceKm) {
  if (distanceKm === null || distanceKm === undefined || Number.isNaN(Number(distanceKm))) return null;
  const val = Number(distanceKm);
  if (val < 1) return `${Math.round(val * 1000)} m away`;
  return `${val % 1 === 0 ? val.toFixed(0) : val.toFixed(1)} km away`;
}
