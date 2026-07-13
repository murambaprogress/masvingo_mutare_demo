/**
 * Map Component using Leaflet + OpenStreetMap
 * Free, no API key required
 */

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { cn } from "@/lib/utils";

// Fix for default marker icons in Leaflet with bundlers
const defaultIcon = L.icon({
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});
L.Marker.prototype.options.icon = defaultIcon;

interface MapViewProps {
  className?: string;
  initialCenter?: { lat: number; lng: number };
  initialZoom?: number;
  onMapReady?: (map: L.Map) => void;
  onMapClick?: (coords: { lat: number; lng: number }) => void;
  markers?: Array<{
    lat: number;
    lng: number;
    name: string;
    status?: "triggered" | "set" | "none";
  }>;
}

export function MapView({
  className,
  initialCenter = { lat: -20.5, lng: 32.0 },
  initialZoom = 7,
  onMapReady,
  onMapClick,
  markers = [],
}: MapViewProps) {
  const mapContainer = useRef<HTMLDivElement>(null);
  const mapInstance = useRef<L.Map | null>(null);
  const markersLayer = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!mapContainer.current) {
      console.error("Map container not found");
      return;
    }

    if (mapInstance.current) {
      console.log("Map already initialized");
      return;
    }

    try {
      console.log("Initializing Leaflet map...");
      // Initialize the map
      const map = L.map(mapContainer.current, {
        center: [initialCenter.lat, initialCenter.lng],
        zoom: initialZoom,
        zoomControl: true,
        scrollWheelZoom: true,
      });

      // Add OpenStreetMap tile layer (free, no API key needed)
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        maxZoom: 19,
      }).addTo(map);

      // Create a layer group for markers
      markersLayer.current = L.layerGroup().addTo(map);

      mapInstance.current = map;
      console.log("Map initialized successfully");

      if (onMapReady) {
        onMapReady(map);
      }
    } catch (error) {
      console.error("Error initializing map:", error);
    }

    // Cleanup on unmount
    return () => {
      if (mapInstance.current) {
        mapInstance.current.remove();
        mapInstance.current = null;
      }
    };
  }, []);

  // Add markers when they change
  useEffect(() => {
    if (!mapInstance.current || !markersLayer.current) return;

    // Clear existing markers
    markersLayer.current.clearLayers();

    // Add new markers
    markers.forEach((marker) => {
      // Skip markers with invalid coordinates
      if (typeof marker.lat !== 'number' || typeof marker.lng !== 'number' ||
        isNaN(marker.lat) || isNaN(marker.lng)) {
        console.warn('Skipping marker with invalid coordinates:', marker);
        return;
      }

      const color = marker.status === "triggered" ? "#ef4444" :
        marker.status === "set" ? "#22c55e" : "#3d4468";

      const customIcon = L.divIcon({
        className: "custom-marker",
        html: `
          <div style="
            width: 20px;
            height: 20px;
            background: ${color};
            border: 3px solid white;
            border-radius: 50%;
            box-shadow: 0 2px 8px rgba(0,0,0,0.3);
          "></div>
        `,
        iconSize: [20, 20],
        iconAnchor: [10, 10],
      });

      L.marker([marker.lat, marker.lng], { icon: customIcon })
        .addTo(markersLayer.current!)
        .bindPopup(`<b>${marker.name}</b>`);
    });
  }, [markers]);

  // Attach click handler for coordinate picking
  useEffect(() => {
    if (!mapInstance.current || !onMapClick) return;

    const handler = (event: L.LeafletMouseEvent) => {
      onMapClick({ lat: event.latlng.lat, lng: event.latlng.lng });
    };

    mapInstance.current.on('click', handler);
    return () => {
      mapInstance.current?.off('click', handler);
    };
  }, [onMapClick]);

  return (
    <div
      ref={mapContainer}
      className={cn("w-full h-full rounded-xl", className)}
      style={{ minHeight: "300px" }}
    />
  );
}
