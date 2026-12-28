import React, { useContext } from 'react';
import { NavigationContext } from '../App';

const NavAdvisor: React.FC = () => {
    const navData = useContext(NavigationContext);

    if (!navData) return null;

    const { navAdvice, refreshNavAdvice, isAdviceLoading } = navData;
    
    let adviceColor = 'text-cyan-300';
    if (navAdvice.toLowerCase().includes('risk') || navAdvice.toLowerCase().includes('warning')) {
        adviceColor = 'text-yellow-400';
    }
    if (navAdvice.toLowerCase().includes('collision')) {
        adviceColor = 'text-red-400';
    }

    return (
        <div className="bg-gray-800/70 rounded-lg shadow-lg p-3 backdrop-blur-sm">
            <div className="flex justify-between items-center mb-2">
                <h3 className="text-lg font-bold text-cyan-300">
                    <i className="fas fa-brain mr-2"></i>AI Navigator
                </h3>
                <button onClick={refreshNavAdvice} disabled={isAdviceLoading} className="text-gray-400 hover:text-white disabled:opacity-50" title="Refresh Advice">
                    <i className={`fas fa-sync ${isAdviceLoading ? 'fa-spin' : ''}`}></i>
                </button>
            </div>
            <p className={`text-sm ${adviceColor} min-h-[40px] flex items-center`}>
                {isAdviceLoading ? 'Analyzing...' : `"${navAdvice}"`}
            </p>
        </div>
    );
};

export default NavAdvisor;
