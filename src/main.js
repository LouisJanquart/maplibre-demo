// src/main.js
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

/**
 * Styles : par défaut les 2 pointent vers la démo MapLibre.
 * Quand tu auras un style sombre (Maputnik), mets l'URL ou "/style-dark.json" (dans public/).
 */
const STYLE_LIGHT = "https://demotiles.maplibre.org/style.json";
const STYLE_DARK = "https://demotiles.maplibre.org/style.json"; // remplace plus tard

// Petit état local
let communesData = null; // on garde le GeoJSON en mémoire pour le ré-appliquer après setStyle()

// Carte
const map = new maplibregl.Map({
  container: "map",
  style: STYLE_LIGHT,
  center: [4.35, 50.85], // Bruxelles
  zoom: 10,
  pitch: 0,
  bearing: 0,
  hash: true,
});

map.addControl(
  new maplibregl.NavigationControl({ visualizePitch: true }),
  "top-right"
);

const statusEl = document.getElementById("status");
const setStatus = (txt) => {
  if (statusEl) statusEl.textContent = txt;
};

// Utilitaire couleur stable par commune (pastel lisible)
const colorFromString = (s) => {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  const hue = h % 360;
  return `hsl(${hue}, 60%, 70%)`;
};

// Charge et affiche les communes (depuis public/communes.geojson)
async function loadCommunes() {
  try {
    const res = await fetch("/communes.geojson"); // => place le fichier dans <project>/public/communes.geojson
    if (!res.ok) {
      setStatus(`communes.geojson introuvable (${res.status})`);
      return;
    }
    communesData = await res.json();

    // Ajoute un id unique & une couleur par commune
    const feats = Array.isArray(communesData.features)
      ? communesData.features
      : [];
    feats.forEach((f, i) => {
      if (f.id == null) f.id = i + 1;
      const key =
        f.properties?.NIS5 ??
        f.properties?.INS ??
        f.properties?.code ??
        f.properties?.NAME_FR ??
        f.properties?.NAME_NL ??
        f.properties?.name ??
        String(f.id);
      if (!f.properties) f.properties = {};
      f.properties._color = colorFromString(String(key));
      f.properties._label =
        f.properties.name ||
        f.properties.NAME_FR ||
        f.properties.NAME_NL ||
        "Commune";
      f.properties._code =
        f.properties.NIS5 || f.properties.INS || f.properties.code || "";
    });

    addCommunesLayers(communesData);
    setStatus("communes chargées");
  } catch (err) {
    console.error("Erreur chargement communes.geojson", err);
    setStatus("Erreur chargement communes.geojson (voir console)");
  }
}

// Ajoute les layers communes (à appeler aussi après un setStyle)
function addCommunesLayers(data) {
  // Supprime d’anciens layers/sources si ré-appel
  ["communes-outline", "communes-fill"].forEach((id) => {
    if (map.getLayer(id)) map.removeLayer(id);
  });
  if (map.getSource("communes")) map.removeSource("communes");

  map.addSource("communes", { type: "geojson", data });

  map.addLayer({
    id: "communes-fill",
    type: "fill",
    source: "communes",
    paint: {
      "fill-color": ["get", "_color"], // chaque commune a sa couleur
      "fill-opacity": [
        "case",
        ["boolean", ["feature-state", "hover"], false],
        0.6, // survol
        0.35, // normal
      ],
    },
  });

  map.addLayer({
    id: "communes-outline",
    type: "line",
    source: "communes",
    paint: { "line-color": "#2b8cbe", "line-width": 1 },
  });

  // Interactions
  let hoveredId = null;

  map.on("mousemove", "communes-fill", (e) => {
    map.getCanvas().style.cursor = "pointer";
    const f = e.features && e.features[0];
    if (!f) return;
    if (hoveredId !== null)
      map.setFeatureState(
        { source: "communes", id: hoveredId },
        { hover: false }
      );
    hoveredId = f.id;
    map.setFeatureState({ source: "communes", id: hoveredId }, { hover: true });
  });

  map.on("mouseleave", "communes-fill", () => {
    map.getCanvas().style.cursor = "";
    if (hoveredId !== null)
      map.setFeatureState(
        { source: "communes", id: hoveredId },
        { hover: false }
      );
    hoveredId = null;
  });

  map.on("click", "communes-fill", (e) => {
    const f = e.features && e.features[0];
    if (!f) return;
    const p = f.properties || {};
    new maplibregl.Popup()
      .setLngLat(e.lngLat)
      .setHTML(`<strong>${p._label}</strong><br/>Code: ${p._code || "-"}`)
      .addTo(map);
  });
}

// Bascule de style (préserve la vue et réapplique nos couches custom)
function preserveViewAndSetStyle(url) {
  const center = map.getCenter();
  const zoom = map.getZoom();
  const pitch = map.getPitch();
  const bearing = map.getBearing();

  map.setStyle(url);

  // Quand le nouveau style est prêt, on restaure la vue et on ré-applique nos layers.
  map.once("styledata", () => {
    map.jumpTo({ center, zoom, pitch, bearing });
    if (communesData) addCommunesLayers(communesData);
  });
}

// ——— Boot ———
map.on("load", () => {
  setStatus("carte chargée");
  loadCommunes(); // charge communes.geojson si présent
});

// ——— UI ———
document
  .getElementById("btnLight")
  ?.addEventListener("click", () => preserveViewAndSetStyle(STYLE_LIGHT));
document
  .getElementById("btnDark")
  ?.addEventListener("click", () => preserveViewAndSetStyle(STYLE_DARK));
document.getElementById("btnPitch")?.addEventListener("click", () => {
  const targetPitch = map.getPitch() < 40 ? 60 : 0;
  const targetBearing = Math.abs(map.getBearing()) < 1 ? 30 : 0;
  map.easeTo({ pitch: targetPitch, bearing: targetBearing, duration: 800 });
});
document.getElementById("btnReset")?.addEventListener("click", () => {
  map.easeTo({
    center: [4.35, 50.85],
    zoom: 10,
    pitch: 0,
    bearing: 0,
    duration: 600,
  });
});
