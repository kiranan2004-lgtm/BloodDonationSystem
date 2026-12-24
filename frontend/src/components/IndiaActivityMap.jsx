import { useEffect, useRef } from 'react';
import L from 'leaflet';

export default function IndiaActivityMap({
  markers = [],
  referenceLocation = null,
  showDistanceLines = false,
  title = 'Karnataka Donor & Blood Bank Map',
}) {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const layerGroupRef = useRef(null);

  const initialRefRef = useRef(referenceLocation);

  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const initialRef = initialRefRef.current;
    const center = initialRef
      ? [Number(initialRef.latitude), Number(initialRef.longitude)]
      : [14.8, 75.8];
    const map = L.map(mapContainerRef.current, {
      center,
      zoom: initialRef ? 10 : 7,
      scrollWheelZoom: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const group = layerGroupRef.current;
    const map = mapInstanceRef.current;
    if (!group || !map) return;
    group.clearLayers();

    const refLat = referenceLocation?.latitude != null ? Number(referenceLocation.latitude) : null;
    const refLon = referenceLocation?.longitude != null ? Number(referenceLocation.longitude) : null;
    const hasRef = refLat != null && refLon != null && !Number.isNaN(refLat) && !Number.isNaN(refLon);

    if (hasRef) {
      const refPin = L.circleMarker([refLat, refLon], {
        radius: 10,
        fillColor: '#1d4ed8',
        color: '#ffffff',
        weight: 3,
        opacity: 1,
        fillOpacity: 0.95,
      });
      refPin.bindPopup(
        `<strong>${referenceLocation.label || 'Search / Request Location'}</strong><br/><span>Approximate reference point</span>`
      );
      refPin.addTo(group);
    }

    const validMarkers = markers.filter(
      (m) => m.latitude != null && m.longitude != null && !Number.isNaN(Number(m.latitude))
    );

    validMarkers.forEach((m) => {
      const mLat = Number(m.latitude);
      const mLon = Number(m.longitude);
      const isBank = m.type === 'BLOOD_BANK';
      const isCamp = m.type === 'CAMP';
      const color = isBank ? '#047857' : isCamp ? '#d97706' : '#dc2626';

      if (showDistanceLines && hasRef && L.polyline) {
        L.polyline(
          [
            [refLat, refLon],
            [mLat, mLon],
          ],
          { color: isBank ? '#059669' : '#ef4444', weight: 1.5, dashArray: '5, 5', opacity: 0.65 }
        ).addTo(group);
      }

      const circle = L.circleMarker([mLat, mLon], {
        radius: isBank ? 9 : 7,
        fillColor: color,
        color: '#ffffff',
        weight: 2,
        opacity: 1,
        fillOpacity: 0.88,
      });
      const distText = m.distance_km != null ? `<br/><em>${m.distance_km} km away</em>` : '';
      circle.bindPopup(`<strong>${m.label}</strong><br/><span>${m.subtitle || ''}</span>${distText}`);
      circle.addTo(group);
    });

    if (hasRef && typeof map.setView === 'function') {
      map.setView([refLat, refLon], validMarkers.length > 0 ? 10 : 9);
    }
  }, [markers, referenceLocation, showDistanceLines]);

  return (
    <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
      <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-slate-900">{title}</h2>
          <p className="text-[11px] text-slate-500">
            Privacy notice: Donor pins reflect approximate locality/city area only — exact home addresses are never shown.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-600">
          <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-red-600" /> Donors</span>
          <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-emerald-700" /> Blood Banks</span>
          <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-blue-700" /> Reference Point</span>
        </div>
      </div>
      <div ref={mapContainerRef} className="h-72 sm:h-80 w-full z-0" aria-label={title} />
    </section>
  );
}
