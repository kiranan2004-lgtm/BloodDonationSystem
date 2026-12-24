import { useState } from 'react';

export function useKarnatakaGeolocation() {
  const [coords, setCoords] = useState(null);
  const [geoConsent, setGeoConsent] = useState(false);
  const [geoStatus, setGeoStatus] = useState('idle'); // idle | requesting | granted | denied | unavailable
  const [geoMessage, setGeoMessage] = useState('');

  const requestLocation = (onSuccess) => {
    if (!geoConsent) {
      setGeoStatus('idle');
      setGeoMessage('Please tick location consent first so LifeLink may access your approximate browser coordinates.');
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoStatus('unavailable');
      setGeoMessage('Browser geolocation is unavailable. Select your Karnataka district, city/town, and locality below.');
      return;
    }

    setGeoStatus('requesting');
    setGeoMessage('Requesting approximate location...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextCoords = {
          latitude: Number(pos.coords.latitude.toFixed(6)),
          longitude: Number(pos.coords.longitude.toFixed(6)),
        };
        setCoords(nextCoords);
        setGeoStatus('granted');
        setGeoMessage(`Approximate location set (${nextCoords.latitude}, ${nextCoords.longitude}).`);
        onSuccess?.(nextCoords);
      },
      (err) => {
        setGeoStatus('denied');
        setGeoMessage(
          err.code === 1
            ? 'Location permission denied. Please choose your Karnataka district, city/town, and locality manually.'
            : 'Unable to detect GPS coordinates right now. Choose your Karnataka district, city/town, and locality manually.'
        );
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 }
    );
  };

  const clearLocation = () => {
    setCoords(null);
    setGeoStatus('idle');
    setGeoMessage('');
  };

  return {
    coords,
    setCoords,
    geoConsent,
    setGeoConsent,
    geoStatus,
    geoMessage,
    requestLocation,
    clearLocation,
  };
}
