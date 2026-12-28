import React, { useContext } from 'react';
import { NavigationContext } from '../App';

interface SettingsPanelProps {
  onClose: () => void;
}

const NumberInput: React.FC<{ label: string; value: number; unit: string; onChange: (value: number) => void; min: number; max: number; step: number; }> = ({ label, value, unit, onChange, min, max, step }) => (
    <div className="flex justify-between items-center p-3 bg-gray-700/50 rounded-lg">
        <label className="font-semibold text-white">{label}</label>
        <div className="flex items-center">
            <input
                type="number"
                value={value}
                onChange={(e) => onChange(parseFloat(e.target.value))}
                min={min}
                max={max}
                step={step}
                className="w-20 bg-gray-900 text-white text-right font-mono rounded-md border border-gray-600 px-2 py-1"
            />
            <span className="ml-2 text-gray-400">{unit}</span>
        </div>
    </div>
);

const Toggle: React.FC<{ label: string; checked: boolean; onChange: (checked: boolean) => void; }> = ({ label, checked, onChange }) => (
    <div className="flex justify-between items-center p-3 bg-gray-700/50 rounded-lg">
        <label className="font-semibold text-white">{label}</label>
        <button
            onClick={() => onChange(!checked)}
            className={`relative inline-flex items-center h-6 rounded-full w-11 transition-colors ${checked ? 'bg-cyan-600' : 'bg-gray-600'}`}
        >
            <span
                className={`inline-block w-4 h-4 transform bg-white rounded-full transition-transform ${checked ? 'translate-x-6' : 'translate-x-1'}`}
            />
        </button>
    </div>
);


const SettingsPanel: React.FC<SettingsPanelProps> = ({ onClose }) => {
    const navData = useContext(NavigationContext);

    if (!navData) return null;

    const { visualOptions, setVisualOptions, alarmSettings, setAlarmSettings } = navData;

    return (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50">
            <div className="bg-gray-800 border border-gray-700 rounded-lg shadow-2xl w-full max-w-md m-4">
                <header className="flex justify-between items-center p-4 border-b border-gray-700">
                    <h2 className="text-xl font-bold text-cyan-300"><i className="fas fa-cog mr-2"></i>Settings</h2>
                    <button onClick={onClose} className="text-gray-400 hover:text-white text-2xl leading-none">&times;</button>
                </header>
                <div className="p-4 space-y-6 max-h-[80vh] overflow-y-auto">
                    <div>
                        <h3 className="text-lg font-bold text-cyan-300 mb-2">Map Display Options</h3>
                        <div className="space-y-3">
                            <Toggle label="Show Maps" checked={visualOptions.showMaps} onChange={c => setVisualOptions(v => ({ ...v, showMaps: c }))} />
                            <Toggle label="Show Grid Lines" checked={visualOptions.showGrid} onChange={c => setVisualOptions(v => ({ ...v, showGrid: c }))} />
                            <Toggle label="Show Surface Effect" checked={visualOptions.showSurface} onChange={c => setVisualOptions(v => ({ ...v, showSurface: c }))} />
                            <Toggle label="Show Depth Contours" checked={visualOptions.showDepthContours} onChange={c => setVisualOptions(v => ({ ...v, showDepthContours: c }))} />
                            <Toggle label="Show Generative Topography" checked={visualOptions.showTopography} onChange={c => setVisualOptions(v => ({ ...v, showTopography: c }))} />
                            <Toggle label="Show Weather Overlay" checked={visualOptions.showWeatherOverlay} onChange={c => setVisualOptions(v => ({ ...v, showWeatherOverlay: c }))} />
                        </div>
                    </div>
                    <div>
                        <h3 className="text-lg font-bold text-cyan-300 mb-2">Alarm Settings</h3>
                        <div className="space-y-3">
                            <NumberInput
                                label="CPA Threshold"
                                value={alarmSettings.cpaThresholdNm}
                                onChange={(val) => setAlarmSettings(as => ({ ...as, cpaThresholdNm: val }))}
                                unit="NM"
                                min={0.1}
                                max={5}
                                step={0.1}
                            />
                            <NumberInput
                                label="TCPA Threshold"
                                value={alarmSettings.tcpaThresholdMin}
                                onChange={(val) => setAlarmSettings(as => ({ ...as, tcpaThresholdMin: val }))}
                                unit="min"
                                min={1}
                                max={30}
                                step={1}
                            />
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default SettingsPanel;