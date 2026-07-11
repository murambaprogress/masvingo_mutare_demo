/**
 * DeviceLocationsMap Page - Gateway Location on Map
 * Shows the radar gateways with GPS coordinates on an OpenStreetMap.
 * Allows editing coordinates — the map pans to match on save.
 */

import { useEffect, useState, useCallback, useRef } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/contexts/AuthContext";
import { getToken, API_BASE_URL } from "@/lib/api";
import Layout from "@/components/Layout";
import { MapView } from "@/components/Map";
import type L from "leaflet";
import {
  MapPin,
  X,
  Wifi,
  WifiOff,
  Navigation,
  Edit2,
  Check,
  RefreshCw,
  Radio,
} from "lucide-react";
import { toast } from "sonner";

/* ---- Types ---- */
interface GatewayConfig {
  gateway_id: string;
  name: string;
  latitude: number;
  longitude: number;
  location: string;
  is_online: boolean;
  last_seen: string | null;
  message_count: number;
}

interface EditForm {
  lat: number;
  lng: number;
  address: string;
}

/* ---- Component ---- */
export default function DeviceLocationsMap() {
  const [, setLocation] = useLocation();
  const { isAuthenticated } = useAuth();

  const [gateways, setGateways] = useState<GatewayConfig[]>([]);
  const [editingGw, setEditingGw] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<EditForm>({ lat: 0, lng: 0, address: "" });
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [lastMapSelection, setLastMapSelection] = useState<{ lat: number; lng: number } | null>(null);

  const mapRef = useRef<L.Map | null>(null);

  useEffect(() => {
    if (!isAuthenticated) setLocation("/");
  }, [isAuthenticated, setLocation]);

  /* ---- Fetch gateways from backend ---- */
  const fetchGateways = useCallback(async () => {
    const token = getToken();
    try {
      const res = await fetch(`${API_BASE_URL}/api/gateways/`, {
        headers: { Authorization: `Token ${token}` },
      });
      if (res.ok) {
        const rawData: GatewayConfig[] = await res.json();
        // Exclude LoRaWAN virtual gateways — they use gateway_id like LORAWAN_XXXX
        const data = rawData.filter(gw => !gw.gateway_id.startsWith('LORAWAN_'));
        setGateways(data);
      }
    } catch (err) {
      console.error("Error fetching gateways:", err);
    }
    setRefreshing(false);
  }, []);

  useEffect(() => {
    fetchGateways();
    const interval = setInterval(fetchGateways, 30000);
    return () => clearInterval(interval);
  }, [fetchGateways]);

  const handleRefresh = () => {
    setRefreshing(true);
    fetchGateways();
  };

  /* ---- Editing ---- */
  const startEditing = (gwId: string) => {
    const gw = gateways.find((g) => g.gateway_id === gwId);
    if (!gw) return;
    setEditForm({ lat: gw.latitude, lng: gw.longitude, address: gw.location });
    setEditingGw(gwId);
    setLastMapSelection(null);
  };

  const saveLocation = async () => {
    if (!editingGw) return;
    setSaving(true);
    const token = getToken();
    try {
      const res = await fetch(`${API_BASE_URL}/api/gateways/${editingGw}`, {
        method: "PATCH",
        headers: {
          Authorization: `Token ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          latitude: editForm.lat,
          longitude: editForm.lng,
          location: editForm.address,
        }),
      });
      if (res.ok) {
        toast.success("Gateway location saved");
        // Update local state
        setGateways((prev) =>
          prev.map((g) =>
            g.gateway_id === editingGw
              ? { ...g, latitude: editForm.lat, longitude: editForm.lng, location: editForm.address }
              : g
          )
        );
        // Pan map to saved location
        if (mapRef.current && editForm.lat && editForm.lng) {
          mapRef.current.setView([editForm.lat, editForm.lng], 15, { animate: true });
        }
        setEditingGw(null);
      } else {
        toast.error("Failed to save location");
      }
    } catch {
      toast.error("Network error saving location");
    }
    setSaving(false);
  };

  const cancelEditing = () => {
    setEditingGw(null);
    setEditForm({ lat: 0, lng: 0, address: "" });
    setLastMapSelection(null);
  };

  const handleMapCoordinatePick = useCallback(
    ({ lat, lng }: { lat: number; lng: number }) => {
      if (!editingGw) return;
      const normalizedLat = parseFloat(lat.toFixed(6));
      const normalizedLng = parseFloat(lng.toFixed(6));
      setEditForm((prev) => ({ ...prev, lat: normalizedLat, lng: normalizedLng }));
      setLastMapSelection({ lat: normalizedLat, lng: normalizedLng });
      toast.success("Coordinates captured from map");
    },
    [editingGw]
  );

  const handleMapReady = useCallback((map: L.Map) => {
    mapRef.current = map;
  }, []);

  if (!isAuthenticated) return null;

  /* ---- Map markers ---- */
  const markers: { lat: number; lng: number; name: string; status: "set" | "triggered" | "none"; }[] = gateways.map((gw) => ({
    lat: gw.latitude,
    lng: gw.longitude,
    name: gw.name || gw.gateway_id,
    status: gw.is_online ? "set" : "triggered",
  }));

  // Add edit-preview marker
  if (editingGw && editForm.lat && editForm.lng) {
    const gw = gateways.find((g) => g.gateway_id === editingGw);
    markers.push({
      lat: editForm.lat,
      lng: editForm.lng,
      name: `New location for ${gw?.name || editingGw}`,
      status: "none" as const,
    });
  }

  // Map center — use first gateway or Masvingo default
  const centerGw = gateways[0];
  const mapCenter = centerGw
    ? { lat: centerGw.latitude, lng: centerGw.longitude }
    : { lat: -20.07, lng: 30.83 };

  return (
    <Layout title="Gateway Locations">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-xl  bg-gradient-to-br from-sky-500 to-indigo-600 flex items-center justify-center flex-shrink-0">
              <MapPin className="w-7 h-7 text-[#FFFDF7]" />
            </div>
            <div className="min-w-0">
              <h1 className="text-2xl font-bold text-[#3d4468]">Gateway Locations</h1>
              <p className="text-[#9499b7]">
                {gateways.length} gateway{gateways.length !== 1 ? "s" : ""} configured
              </p>
            </div>
          </div>
          <button
            onClick={handleRefresh}
            disabled={refreshing}
            className="neu-btn flex items-center gap-2 px-4 py-2 rounded-xl text-[#6c7293] hover:text-gray-800"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>

        {/* Gateway Cards */}
        <div className="grid sm:grid-cols-2 gap-4">
          {gateways.map((gw) => {
            const isEditing = editingGw === gw.gateway_id;

            return (
              <div key={gw.gateway_id} className="neu-card p-5 rounded-2xl">
                {/* Card header */}
                <div className="flex items-start justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-xl neu-raised flex items-center justify-center">
                      {gw.is_online ? (
                        <Wifi className="w-6 h-6 text-[#6c7293]" />
                      ) : (
                        <WifiOff className="w-6 h-6 text-[#cc0000]" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-[#3d4468] truncate">{gw.name}</p>
                      <p className="text-[11px] text-[#9499b7] font-mono">{gw.gateway_id}</p>
                    </div>
                  </div>
                  <span
                    className={`neu-badge px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap ${
                      gw.is_online ? "text-[#6c7293]" : "text-[#cc0000]"
                    }`}
                  >
                    <span className={`inline-block w-2 h-2 rounded-full mr-1.5 ${gw.is_online ? "bg-emerald-400" : "bg-[#cc0000]"}`}></span>
                    {gw.is_online ? "ONLINE" : "OFFLINE"}
                  </span>
                </div>

                {/* Edit form */}
                {isEditing ? (
                  <div className="space-y-3 p-4 rounded-xl neu-flat">
                    <h4 className="font-medium text-[#3d4468] flex items-center gap-2">
                      <Navigation className="w-4 h-4" />
                      Edit GPS Coordinates
                    </h4>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-xs text-[#6c7293] block mb-1">Latitude</label>
                        <input
                          type="number"
                          step="0.0001"
                          value={editForm.lat}
                          onChange={(e) =>
                            setEditForm({ ...editForm, lat: parseFloat(e.target.value) || 0 })
                          }
                          className="w-full px-3 py-2 rounded-lg text-sm"
                          placeholder="-18.9707"
                        />
                      </div>
                      <div>
                        <label className="text-xs text-[#6c7293] block mb-1">Longitude</label>
                        <input
                          type="number"
                          step="0.0001"
                          value={editForm.lng}
                          onChange={(e) =>
                            setEditForm({ ...editForm, lng: parseFloat(e.target.value) || 0 })
                          }
                          className="w-full px-3 py-2 rounded-lg text-sm"
                          placeholder="32.6727"
                        />
                      </div>
                    </div>
                    <div className="text-xs text-[#3d4468] bg-[#edf0f4]/60 border border-[#bec3cf] rounded-lg px-3 py-2">
                      Tip: Click anywhere on the map below to drop a pin and auto-fill these coordinates.
                    </div>
                    {lastMapSelection && (
                      <p className="text-[11px] text-[#6c7293] font-mono">
                        Selected from map: {lastMapSelection.lat.toFixed(6)}, {lastMapSelection.lng.toFixed(6)}
                      </p>
                    )}
                    <div>
                      <label className="text-xs text-[#6c7293] block mb-1">Address / Site Name</label>
                      <input
                        type="text"
                        value={editForm.address}
                        onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg text-sm"
                        placeholder="Masvingo Water Works"
                      />
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={saveLocation}
                        disabled={saving}
                        className="flex-1 flex items-center justify-center gap-2 px-4 py-2 rounded-xl neu-btn bg-gradient-to-br from-[#3d4468] to-[#6c7293] text-[#FFFDF7] font-medium transition-colors disabled:opacity-50"
                      >
                        <Check className="w-4 h-4" />
                        {saving ? "Saving…" : "Save"}
                      </button>
                      <button
                        onClick={cancelEditing}
                        className="flex-1 flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#bec3cf] text-[#6c7293] font-medium hover:bg-[#bec3cf] transition-colors"
                      >
                        <X className="w-4 h-4" />
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {/* GPS display */}
                    <div className="p-3 rounded-xl bg-[#edf0f4] flex items-center justify-between">
                      <div>
                        <p className="text-xs text-[#9499b7] mb-1">GPS Coordinates</p>
                        <p className="font-mono text-sm text-[#3d4468]">
                          {gw.latitude.toFixed(4)}, {gw.longitude.toFixed(4)}
                        </p>
                        {gw.location && (
                          <p className="text-xs text-[#9499b7] mt-1">{gw.location}</p>
                        )}
                      </div>
                      <button
                        onClick={() => startEditing(gw.gateway_id)}
                        className="p-2 rounded-lg hover:bg-[#bec3cf] text-[#9499b7] hover:text-[#6c7293] transition-colors"
                        title="Edit location"
                      >
                        <Edit2 className="w-5 h-5" />
                      </button>
                    </div>

                    {/* Stats */}
                    <div className="grid grid-cols-2 gap-2 text-center text-sm">
                      <div className="p-2 rounded-lg bg-[#edf0f4]">
                        <p className="text-[#9499b7] text-xs">Messages</p>
                        <p className="font-bold text-[#3d4468]">{gw.message_count.toLocaleString()}</p>
                      </div>
                      <div className="p-2 rounded-lg bg-[#edf0f4]">
                        <p className="text-[#9499b7] text-xs">Last Seen</p>
                        <p className="font-bold text-[#3d4468] text-xs">
                          {gw.last_seen
                            ? new Date(gw.last_seen).toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                              })
                            : "Never"}
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Map View */}
        <div className="p-6 neu-card rounded-2xl">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-8 h-8 rounded-lg neu-raised flex items-center justify-center">
              <Radio className="w-4 h-4 text-[#6c7293]" />
            </div>
            <h2 className="text-lg font-semibold text-[#3d4468]">Map View</h2>
            <div className="flex items-center gap-4 ml-auto text-xs">
              <div className="flex items-center gap-1">
                <div className="w-3 h-3 rounded-full bg-emerald-500 border-2 border-white"></div>
                <span className="text-[#6c7293]">Online</span>
              </div>
              <div className="flex items-center gap-1">
                <div className="w-3 h-3 rounded-full bg-rose-500 border-2 border-white"></div>
                <span className="text-[#6c7293]">Offline</span>
              </div>
              {editingGw && (
                <div className="flex items-center gap-1">
                  <div className="w-3 h-3 rounded-full bg-[#cc0000] border-2 border-white"></div>
                  <span className="text-[#6c7293]">Preview</span>
                </div>
              )}
            </div>
          </div>
          <p className="text-xs text-[#6c7293] mb-3">
            {editingGw
              ? "Click on the map to pick coordinates for the gateway you are editing."
              : "The map shows your gateway location. Click Edit on a gateway card to update its position."}
          </p>
          <div className="w-full h-[500px] rounded-xl overflow-hidden">
            <MapView
              markers={markers}
              initialCenter={mapCenter}
              initialZoom={15}
              onMapClick={handleMapCoordinatePick}
              onMapReady={handleMapReady}
            />
          </div>
        </div>

        {/* Instructions */}
        <div className="neu-card p-5 rounded-2xl">
          <h3 className="font-semibold text-[#3d4468] mb-3 flex items-center gap-2">
            <Navigation className="w-5 h-5" />
            How to Set Gateway GPS Coordinates
          </h3>
          <div className="text-sm text-[#6c7293] space-y-2">
            <p>1. Click the <strong>Edit</strong> (pencil) button on the gateway card above</p>
            <p>2. Either type coordinates directly, or click anywhere on the map to auto-fill</p>
            <p>3. Optionally add a site name or address for reference</p>
            <p>4. Click <strong>Save</strong> — the map will pan to the new location</p>
          </div>
        </div>
      </div>
    </Layout>
  );
}
