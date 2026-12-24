import '@testing-library/jest-dom';
import React from 'react';
import { vi } from 'vitest';

vi.mock('leaflet', () => {
  const layerGroup = {
    addTo: vi.fn(() => layerGroup),
    clearLayers: vi.fn(),
  };
  const mapInstance = { remove: vi.fn() };
  return {
    default: {
      map: vi.fn(() => mapInstance),
      tileLayer: vi.fn(() => ({ addTo: vi.fn() })),
      layerGroup: vi.fn(() => layerGroup),
      circleMarker: vi.fn(() => ({ bindPopup: vi.fn(), addTo: vi.fn() })),
    },
  };
});

vi.mock('recharts', () => {
  const Box = ({ children }) => React.createElement('div', null, children);
  return {
    ResponsiveContainer: Box,
    BarChart: Box,
    Bar: Box,
    PieChart: Box,
    Pie: Box,
    Cell: Box,
    XAxis: Box,
    YAxis: Box,
    CartesianGrid: Box,
    Tooltip: Box,
    Legend: Box,
  };
});

if (typeof HTMLDialogElement !== 'undefined') {
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function close() {
    this.open = false;
  };
}

if (typeof Element !== 'undefined') {
  Element.prototype.scrollIntoView = vi.fn();
}
