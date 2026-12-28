import React, { useState, createContext, useEffect } from 'react';
import { useNavigationData } from './hooks/useNavigationData';
import { NavigationContextType, Route, Alarm, AnchorStatus, VisualOptions, Waypoint, AlarmSettings, LogEntry } from './types';
import Dashboard from './components/Dashboard';
import RoutePlanner from './components/RoutePlanner';
import AlertsPanel from './components/AlertsPanel';
import SettingsPanel from './components/SettingsPanel';
import NavLogPanel from './components/NavLogPanel';
import CitizenSciencePanel from './components/CitizenSciencePanel';
import { getDynamicNavAdvice } from './services/geminiService';

export const NavigationContext = createContext<NavigationContextType | null>(null);

// --- HELPER FUNCTIONS ---

// Haversine formula to calculate distance between two lat/lon points in meters
const haversineDistance = (lat1: number, lon1: number, lat2: number, lon2: number) => {
  const R = 6371e3; // metres
  const φ1 = lat1 * Math.PI/180;
  const φ2 = lat2 * Math.PI/180;
  const Δφ = (lat2-lat1) * Math.PI/180;
  const Δλ = (lon2-lon1) * Math.PI/180;
  const a = Math.sin(Δφ/2) * Math.sin(Δφ/2) + Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ/2) * Math.sin(Δλ/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  return R * c; // in metres
}

const App: React.FC = () => {
  const { ownShip, aisTargets, weather } = useNavigationData();
  const [activeView, setActiveView] = useState<'dashboard' | 'route' | 'science'>('dashboard');
  
  // --- STATE MANAGEMENT ---
  const [alarms, setAlarms] = useState<Alarm[]>([]);
  const [isAlertsPanelOpen, setIsAlertsPanelOpen] = useState(false);
  const [mobWaypoint, setMobWaypoint] = useState<{ lat: number; lon: number } | null>(null);
  const [anchorStatus, setAnchorStatus] = useState<AnchorStatus>({ active: false, lat: 0, lon: 0, radius: 50 });
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [visualOptions, setVisualOptions] = useState<VisualOptions>({
    showMaps: true,
    showGrid: true,
    showTopography: false,
    showDepthContours: true,
    showSurface: true,
    showWeatherOverlay: false,
  });
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState<boolean>(false);

  useEffect(() => {
    const handleQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
  }, []);
  const [navAdvice, setNavAdvice] = useState<string>('Ready. Click refresh for AI navigation advice.');
  const [isAdviceLoading, setIsAdviceLoading] = useState<boolean>(false);
  const [alarmSettings, setAlarmSettings] = useState<AlarmSettings>({
    cpaThresholdNm: 1.0,
    tcpaThresholdMin: 10,
  });
  const [navLog, setNavLog] = useState<LogEntry[]>([]);
  const [isNavLogOpen, setIsNavLogOpen] = useState(false);

  const [initialRoute] = useState<Route>({
    id: 'route1',
    name: 'Isla Espíritu Santo',
    waypoints: [
        { id: 'wp1', name: 'La Paz Anchorage', lat: 23.980344, lon: -109.737428 },
        { id: 'wp2', name: 'Ensenada Grande', lat: 24.5400, lon: -110.3500 }
    ]
  });
  
  const [activeRoute, setActiveRoute] = useState<Route | null>(initialRoute);
  
  const updateRoute = (route: Route) => {
    if (activeRoute && route.id === activeRoute.id) {
        setActiveRoute(route);
    }
  }

  const addWaypointAtCoord = (lat: number, lon: number) => {
    if (!activeRoute) return;
    const newWaypoint: Waypoint = {
        id: new Date().toISOString(),
        name: `WP ${activeRoute.waypoints.length + 1}`,
        lat: lat,
        lon: lon,
    };
    updateRoute({ ...activeRoute, waypoints: [...activeRoute.waypoints, newWaypoint]});
  }

  // --- AI NAV ADVICE (on-demand to preserve API quota) ---
  const refreshNavAdvice = async () => {
    if (isAdviceLoading) return;
    setIsAdviceLoading(true);
    try {
      const advice = await getDynamicNavAdvice(ownShip, aisTargets, activeRoute, weather);
      setNavAdvice(advice);
    } finally {
      setIsAdviceLoading(false);
    }
  };

  // --- NAV LOG ---
  useEffect(() => {
    const logInterval = setInterval(() => {
        setNavLog(prevLog => [
            ...prevLog,
            {
                timestamp: Date.now(),
                lat: ownShip.lat,
                lon: ownShip.lon,
                sog: ownShip.sog,
                cog: ownShip.cog,
                depth: ownShip.depth,
                windSpeed: weather.windSpeed,
            }
        ]);
    }, 60000); // Log every minute

    return () => clearInterval(logInterval);
  }, [ownShip, weather]);

  const clearNavLog = () => {
      if (window.confirm("Are you sure you want to clear the navigation log?")) {
          setNavLog([]);
      }
  };

  // --- ALARM LOGIC ---
  useEffect(() => {
    // CPA/TCPA Collision Alarm Check
    aisTargets.forEach(target => {
      if (target.cpa < alarmSettings.cpaThresholdNm && target.tcpa < alarmSettings.tcpaThresholdMin) {
        const alarmExists = alarms.some(a => a.type === 'cpa' && a.targetId === target.id && !a.acknowledged);
        if (!alarmExists) {
          triggerAlarm({ type: 'cpa', message: `Collision risk: ${target.name}`, targetId: target.id });
        }
      }
    });

    // Anchor Watch Alarm Check
    if (anchorStatus.active) {
      const distance = haversineDistance(ownShip.lat, ownShip.lon, anchorStatus.lat, anchorStatus.lon);
      if (distance > anchorStatus.radius) {
        const alarmExists = alarms.some(a => a.type === 'anchor' && !a.acknowledged);
        if (!alarmExists) {
          triggerAlarm({ type: 'anchor', message: `Anchor Dragging! Drifting ${Math.round(distance)}m.` });
        }
      }
    }

  }, [aisTargets, ownShip, anchorStatus, alarmSettings]);

  const triggerAlarm = (alarmInfo: Omit<Alarm, 'id' | 'timestamp' | 'acknowledged'>) => {
    const newAlarm: Alarm = {
      id: new Date().toISOString(),
      timestamp: Date.now(),
      acknowledged: false,
      ...alarmInfo,
    };
    setAlarms(prev => [newAlarm, ...prev]);
    setIsAlertsPanelOpen(true);
  };

  const acknowledgeAlarm = (id: string) => {
    setAlarms(prev => prev.map(a => a.id === id ? { ...a, acknowledged: true } : a));
  };
  
  // --- SAFETY FEATURE HANDLERS ---
  const handleMob = () => {
    if (mobWaypoint || window.confirm('Activate Man Overboard protocol? This will create a priority waypoint at the current position.')) {
      setMobWaypoint({ lat: ownShip.lat, lon: ownShip.lon });
      setActiveView('dashboard');
    }
  };
  
  const cancelMob = () => {
    setMobWaypoint(null);
  };
  
  const toggleAnchorWatch = () => {
    if (anchorStatus.active) {
      setAnchorStatus({ ...anchorStatus, active: false });
    } else {
      const radiusStr = prompt("Enter anchor swing radius in meters:", "50");
      const radius = radiusStr ? parseInt(radiusStr, 10) : null;
      if (radius && !isNaN(radius) && radius > 0) {
        setAnchorStatus({ active: true, lat: ownShip.lat, lon: ownShip.lon, radius: radius });
      }
    }
  };
  
  const navContextValue: NavigationContextType = {
    ownShip,
    aisTargets,
    activeRoute,
    weather,
    setActiveRoute,
    updateRoute,
    addWaypointAtCoord,
    alarms,
    acknowledgeAlarm,
    alarmSettings,
    setAlarmSettings,
    mobWaypoint,
    handleMob,
    cancelMob,
    anchorStatus,
    toggleAnchorWatch,
    visualOptions,
    setVisualOptions,
    navAdvice,
    refreshNavAdvice,
    isAdviceLoading,
    navLog,
    clearNavLog,
  };

  return (
    <NavigationContext.Provider value={navContextValue}>
      <div className="h-screen w-screen flex flex-col antialiased" style={{ fontFamily: 'sans-serif' }}>
        {gmpQuotaExceeded && (
          <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
            <span>
              Google Maps Platform quota reached. If you are the app owner, visit{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-amber-950 hover:text-amber-800"
              >
                maps developer site
              </a>{' '}
              for instructions to update your account.
            </span>
          </div>
        )}
        <div className="flex-grow flex min-h-0">
        <style>{`
          @keyframes bell-shake {
            0% { transform: rotate(0); }
            15% { transform: rotate(5deg); }
            30% { transform: rotate(-5deg); }
            45% { transform: rotate(4deg); }
            60% { transform: rotate(-4deg); }
            75% { transform: rotate(2deg); }
            85% { transform: rotate(-2deg); }
            92% { transform: rotate(1deg); }
            100% { transform: rotate(0); }
          }
          .animate-bell-shake {
            animation: bell-shake 0.8s both;
          }
        `}</style>
        <aside className="w-16 bg-gray-900/90 backdrop-blur-sm flex flex-col items-center p-2 space-y-4 z-30 shadow-2xl">
          <div className="text-cyan-400 text-2xl font-bold">AN</div>
          <nav className="flex flex-col space-y-2">
            <button onClick={() => setActiveView('dashboard')} className={`p-3 rounded-lg transition-colors ${activeView === 'dashboard' ? 'bg-cyan-600' : 'hover:bg-cyan-700/50'}`} title="Dashboard">
              <i className="fas fa-compass"></i>
            </button>
            <button onClick={() => setActiveView('route')} className={`p-3 rounded-lg transition-colors ${activeView === 'route' ? 'bg-cyan-600' : 'hover:bg-cyan-700/50'}`} title="Route Planner">
              <i className="fas fa-route"></i>
            </button>
            <button onClick={() => setActiveView('science')} className={`p-3 rounded-lg transition-colors ${activeView === 'science' ? 'bg-cyan-600' : 'hover:bg-cyan-700/50'}`} title="Citizen Science">
              <i className="fas fa-binoculars"></i>
            </button>
          </nav>
          <div className="mt-auto flex flex-col space-y-2">
            <button onClick={handleMob} className="p-3 text-red-400 hover:bg-red-500/50 rounded-lg transition-colors" title="Man Overboard">
              <i className="fas fa-life-ring"></i>
            </button>
            <button onClick={toggleAnchorWatch} className={`p-3 ${anchorStatus.active ? 'text-cyan-400' : ''} hover:bg-cyan-700/50 rounded-lg transition-colors`} title="Anchor Watch">
              <i className={`fas fa-anchor ${anchorStatus.active ? 'animate-pulse' : ''}`}></i>
            </button>
            <button onClick={() => setIsAlertsPanelOpen(true)} className="p-3 relative hover:bg-yellow-600/50 rounded-lg transition-colors" title="Alerts">
              <i className={`fas fa-bell ${alarms.some(a => !a.acknowledged) ? 'text-yellow-400 animate-bell-shake' : ''}`}></i>
              {alarms.some(a => !a.acknowledged) && <span className="absolute top-1 right-1 block h-3 w-3 rounded-full bg-red-500 border-2 border-gray-900"></span>}
            </button>
            <button onClick={() => setIsNavLogOpen(true)} className="p-3 hover:bg-cyan-700/50 rounded-lg transition-colors" title="Navigation Log">
              <i className="fas fa-book-open"></i>
            </button>
            <button onClick={() => setIsSettingsOpen(true)} className="p-3 hover:bg-cyan-700/50 rounded-lg transition-colors" title="Settings">
              <i className="fas fa-cog"></i>
            </button>
          </div>
        </aside>

        <main className="flex-grow bg-gray-800 min-w-0 overflow-hidden">
          {activeView === 'dashboard' && <Dashboard />}
          {activeView === 'route' && <RoutePlanner />}
          {activeView === 'science' && <CitizenSciencePanel />}
        </main>
        
        {isAlertsPanelOpen && <AlertsPanel alarms={alarms} onAcknowledge={acknowledgeAlarm} onClose={() => setIsAlertsPanelOpen(false)} />}
        {isSettingsOpen && <SettingsPanel onClose={() => setIsSettingsOpen(false)} />}
        {isNavLogOpen && <NavLogPanel onClose={() => setIsNavLogOpen(false)} />}
        </div>
      </div>
    </NavigationContext.Provider>
  );
};

export default App;