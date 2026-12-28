import { useState, useEffect } from 'react';
import { OwnShipData, AisTarget, WeatherData } from '../types';

// Helper function to generate a random number in a range
const randomInRange = (min: number, max: number) => Math.random() * (max - min) + min;

// Initial mock data
const initialOwnShip: OwnShipData = {
  lat: 23.980344,
  lon: -109.737428,
  sog: 7.0,
  cog: 320,
  heading: 320,
  depth: 45.0,
};

const initialAisTargets: AisTarget[] = [
  { id: 'MMSI2345', name: 'CABO EXPRESS', lat: 23.99, lon: -109.74, sog: 7.2, cog: 150, cpa: 1.2, tcpa: 10 },
  { id: 'MMSI6789', name: 'EL PESCADOR', lat: 23.97, lon: -109.72, sog: 4.1, cog: 330, cpa: 0.8, tcpa: 15 },
  { id: 'MMSI1011', name: 'MARISOL', lat: 23.985, lon: -109.71, sog: 12.5, cog: 270, cpa: 2.5, tcpa: 8 },
];

const initialWeather: WeatherData = {
    windSpeed: 12,
    windDirection: 270,
    currentSpeed: 0.5,
    currentDirection: 160,
};

export const useNavigationData = () => {
  const [ownShip, setOwnShip] = useState<OwnShipData>(initialOwnShip);
  const [aisTargets, setAisTargets] = useState<AisTarget[]>(initialAisTargets);
  const [weather, setWeather] = useState<WeatherData>(initialWeather);

  useEffect(() => {
    const interval = setInterval(() => {
      // Simulate own ship movement
      setOwnShip(prev => {
        const sog_kps = (prev.sog * 1.852) / 3600; // speed over ground in km per second
        const cog_rad = prev.cog * (Math.PI / 180);
        
        const km_per_deg_lat = 111.32;
        const km_per_deg_lon = km_per_deg_lat * Math.cos(prev.lat * (Math.PI / 180));

        const lat_change_kps = sog_kps * Math.cos(cog_rad);
        const lon_change_kps = sog_kps * Math.sin(cog_rad);
        
        const lat_change_deg_s = lat_change_kps / km_per_deg_lat;
        const lon_change_deg_s = lon_change_kps / km_per_deg_lon;

        const newLat = prev.lat + lat_change_deg_s;
        const newLon = prev.lon + lon_change_deg_s;
        
        return {
            ...prev,
            lat: newLat,
            lon: newLon,
            sog: Math.max(0, prev.sog + randomInRange(-0.1, 0.1)),
            depth: Math.max(0, prev.depth + randomInRange(-0.2, 0.2)),
        };
      });

      // Simulate AIS target movements
      setAisTargets(prevTargets => prevTargets.map(target => ({
        ...target,
        lat: target.lat + randomInRange(-0.0005, 0.0005),
        lon: target.lon + randomInRange(-0.0005, 0.0005),
        cpa: Math.max(0.1, target.cpa + randomInRange(-0.05, 0.05)),
        tcpa: Math.max(1, target.tcpa - (1/60)),
      })));
      
      // Simulate weather changes
      setWeather(prevWeather => ({
          ...prevWeather,
          windSpeed: Math.max(0, prevWeather.windSpeed + randomInRange(-0.2, 0.2)),
      }));

    }, 1000); // Update every second

    return () => clearInterval(interval);
  }, []);

  return { ownShip, aisTargets, weather };
};