import { useCallback, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  KARNATAKA_DISTRICTS,
  RADIUS_OPTIONS,
  getCitiesForDistrict,
  getCoordinatesForLocation,
  getDistrictsList,
} from '../utils/locations';

export function useLocations() {
  const { publicMeta } = useAuth();
  const locationsMap = publicMeta.locations;
  const metaDistricts = publicMeta.districts;

  const districts = useMemo(() => {
    if (Array.isArray(metaDistricts) && metaDistricts.length === 31) {
      return metaDistricts;
    }
    const list = getDistrictsList(locationsMap || {});
    return list.length ? list : KARNATAKA_DISTRICTS;
  }, [locationsMap, metaDistricts]);

  const getCities = useCallback(
    (district) => getCitiesForDistrict(locationsMap || {}, district),
    [locationsMap]
  );

  const getCoordinates = useCallback(
    (district, city) => getCoordinatesForLocation(locationsMap || {}, district, city),
    [locationsMap]
  );

  return {
    locationsMap: locationsMap || {},
    districts,
    radiusOptions: RADIUS_OPTIONS,
    getCities,
    getCoordinates,
  };
}
