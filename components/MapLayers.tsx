import React, { useContext, useMemo } from 'react';
import { NavigationContext } from '../App';

interface MapLayersProps {
    view: { zoom: number; center: { lat: number, lon: number } };
    mapSize: { width: number; height: number };
    latLonToScreen: (lat: number, lon: number) => { x: number, y: number };
}

// Simple seeded random function
const rand = (s: number) => {
    const x = Math.sin(s) * 10000;
    return x - Math.floor(x);
};

const MapLayers: React.FC<MapLayersProps> = ({ view, mapSize, latLonToScreen }) => {
    const navData = useContext(NavigationContext);
    if (!navData) return null;
    const { visualOptions, themeMode } = navData;
    const isLight = themeMode === 'light';

    const gridLines = useMemo(() => {
        if (!visualOptions.showGrid || !mapSize.width || !mapSize.height || !view.zoom) return null;

        const { width, height } = mapSize;
        const { center, zoom } = view;

        const lines = { horizontal: [] as { y: number, label: string }[], vertical: [] as { x: number, label: string }[] };
        const worldSize = 256 * Math.pow(2, zoom);
        const lonDegPerPixel = 360 / worldSize;
        const latDegPerPixel = lonDegPerPixel * Math.cos(center.lat * Math.PI / 180);

        const latSpan = height * latDegPerPixel;
        const lonSpan = width * lonDegPerPixel;

        const getStep = (span: number) => {
            const minSpacing = 100; // pixels
            const roughStep = (span / (width / minSpacing));
            const power = Math.pow(10, Math.floor(Math.log10(roughStep)));
            const magnitude = roughStep / power;
            if (magnitude < 2) return power;
            if (magnitude < 5) return 2 * power;
            return 5 * power;
        };
        
        const latStep = getStep(latSpan);
        const lonStep = getStep(lonSpan);

        const startLat = Math.floor((center.lat - latSpan / 2) / latStep) * latStep;
        const endLat = center.lat + latSpan / 2;
        for (let lat = startLat; lat <= endLat; lat += latStep) {
            lines.horizontal.push({ y: latLonToScreen(lat, center.lon).y, label: lat.toFixed(3) });
        }

        const startLon = Math.floor((center.lon - lonSpan / 2) / lonStep) * lonStep;
        const endLon = center.lon + lonSpan / 2;
        for (let lon = startLon; lon <= endLon; lon += lonStep) {
            lines.vertical.push({ x: latLonToScreen(center.lat, lon).x, label: lon.toFixed(3) });
        }
        
        return lines;

    }, [visualOptions.showGrid, view.center, view.zoom, mapSize, latLonToScreen]);
    
    // Simple generative topography for visual effect
    const topography = useMemo(() => {
        if (!visualOptions.showTopography) return null;
        const seed = Math.floor(view.center.lat * 10) + Math.floor(view.center.lon * 10);
        
        const contours = [];
        for (let i = 0; i < 20; i++) {
            const randomLat = view.center.lat + (rand(seed + i * 3) - 0.5) * 0.5;
            const randomLon = view.center.lon + (rand(seed + i * 5) - 0.5) * 0.5 / Math.cos(view.center.lat * Math.PI / 180);
            const pos = latLonToScreen(randomLat, randomLon);
            const radius = rand(seed + i * 7) * 200 * view.zoom;
            contours.push(
                <circle key={i} cx={pos.x} cy={pos.y} r={radius} fill="#1e40af" stroke="#1d4ed8" strokeWidth="1" strokeOpacity="0.3" />
            );
        }
        return <g opacity={isLight ? "0.2" : "0.5"}>{contours}</g>;

    }, [visualOptions.showTopography, view.center, view.zoom, mapSize.width, latLonToScreen, isLight]);

    // Generative depth contours
    const depthContours = useMemo(() => {
        if (!visualOptions.showDepthContours) return null;
        const seed = Math.floor(view.center.lat * 100) + Math.floor(view.center.lon * 100);

        const paths = [];
        const colors = isLight ? ["#0284c7", "#0369a1", "#075985"] : ["#0ea5e9", "#0284c7", "#0369a1"]; // 10m, 20m, 50m

        for(let c = 0; c < colors.length; c++) {
            let pathData = "";
            const numPoints = 15;
            for (let i = 0; i < numPoints + 1; i++) {
                const angle = (i / numPoints) * Math.PI * 2;
                const baseRadius = (c + 1) * 0.15 + rand(seed + c * 11) * 0.05;
                const radius = baseRadius + (rand(seed + i * 13 + c) - 0.5) * 0.08;
                
                const lat = view.center.lat + radius * Math.sin(angle);
                const lon = view.center.lon + radius * Math.cos(angle) / Math.cos(view.center.lat * Math.PI / 180);
                const pos = latLonToScreen(lat, lon);
                
                if (i === 0) {
                    pathData += `M ${pos.x} ${pos.y} `;
                } else if (i % 2 === 0) {
                    pathData += `Q ${pos.x + rand(i)*20 - 10} ${pos.y + rand(i+1)*20 - 10}, ${pos.x} ${pos.y} `;
                } else {
                     pathData += `T ${pos.x} ${pos.y} `;
                }
            }
            paths.push(
                <path key={c} d={pathData} fill="none" stroke={colors[c]} strokeWidth="2" opacity={isLight ? "0.35" : "0.4"} />
            );
        }
        return <g>{paths}</g>;

    }, [visualOptions.showDepthContours, view.center, view.zoom, mapSize.width, latLonToScreen, isLight]);


    return (
        <g className="pointer-events-none">
            {/* Subtle Sea Surface Tint */}
            {visualOptions.showSurface && (
                <rect width="100%" height="100%" fill={isLight ? "#e0f2fe" : "#061326"} opacity={isLight ? "0.08" : "0.14"} />
            )}
            {topography}
            {depthContours}
            {gridLines && (
                <g className="grid">
                    {gridLines.horizontal.map((line, i) => <line key={`h-${i}`} x1="0" y1={line.y} x2={mapSize.width} y2={line.y} stroke={isLight ? "rgba(15, 23, 42, 0.12)" : "rgba(56, 189, 248, 0.14)"} strokeWidth="1" />)}
                    {gridLines.vertical.map((line, i) => <line key={`v-${i}`} x1={line.x} y1="0" x2={line.x} y2={mapSize.height} stroke={isLight ? "rgba(15, 23, 42, 0.12)" : "rgba(56, 189, 248, 0.14)"} strokeWidth="1" />)}
                </g>
            )}
        </g>
    );
};

export default MapLayers;