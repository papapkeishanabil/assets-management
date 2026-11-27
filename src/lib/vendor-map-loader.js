let loading;

export function loadVendorMap() {
  if (!loading) {
    loading = Promise.all([import('leaflet'), import('leaflet/dist/leaflet.css')])
      .then(([module]) => module.default || module)
      .catch((error) => { loading = null; throw error; });
  }
  return loading;
}

export function vendorTileConfig() {
  const url = import.meta.env.VITE_VENDOR_MAP_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
  const parsed = new URL(url.replace(/\{[zxy]\}/g, '0'));
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password || !['{z}', '{x}', '{y}'].every((p) => url.includes(p))) {
    throw new Error('Konfigurasi peta dasar tidak valid. Daftar lokasi dan rute tetap tersedia.');
  }
  const extra = (import.meta.env.VITE_VENDOR_MAP_TILE_CREDIT || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  return { url, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>' + (extra ? ` · ${extra}` : '') };
}

// Citra satelit Esri World Imagery — tanpa API key; atribusi sesuai ketentuan layanan.
export function vendorSatelliteConfig() {
  const url = import.meta.env.VITE_VENDOR_MAP_SATELLITE_URL || 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
  const parsed = new URL(url.replace(/\{[zxy]\}/g, '0'));
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password || !['{z}', '{x}', '{y}'].every((p) => url.includes(p))) {
    throw new Error('Konfigurasi citra satelit tidak valid. Peta dasar standar tetap tersedia.');
  }
  return { url, attribution: 'Esri, Maxar, Earthstar Geographics, and the GIS User Community' };
}

// Overlay label jalan/tempat transparan (mode Hybrid di atas citra satelit).
// CARTO "dark_only_labels": teks terang ber-halo, memuat nama jalan OSM.
export function vendorSatelliteLabelsConfig() {
  const url = import.meta.env.VITE_VENDOR_MAP_LABELS_URL || 'https://{s}.basemaps.cartocdn.com/dark_only_labels/{z}/{x}/{y}{r}.png';
  const probe = new URL(url.replace(/\{[s z x y r]\}/g, '0').replace(/\{[^}]+\}/g, '0'));
  if (probe.protocol !== 'https:' || probe.username || probe.password) {
    throw new Error('Konfigurasi label peta tidak valid. Citra satelit tetap tersedia.');
  }
  return { url, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a> &copy; <a href="https://carto.com/attributions" target="_blank" rel="noopener noreferrer">CARTO</a>' };
}
