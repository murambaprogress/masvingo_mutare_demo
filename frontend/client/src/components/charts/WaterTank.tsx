import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { AlertTriangle, Droplets, WifiOff } from "lucide-react";

interface WaterTankProps {
    level: number; // 0 to 100
    title?: string;
    unit?: string;
    capacity?: number;
    lowLevelThreshold?: number;   // Default 25% — flashing orange
    almostFullThreshold?: number; // Default 75% — solid orange
    highLevelThreshold?: number;  // Default 80% — flashing red
    deadWaterLevel?: number; // percentage
    deviceName?: string;
    onClick?: () => void;
    selected?: boolean;
    volumeLabel?: string; // volume text shown inside the tank body
    status?: "online" | "offline";
    lastComm?: string;
}

const WaterTank: React.FC<WaterTankProps> = ({
    level,
    title = "Tank Volume",
    unit = "%",
    capacity = 100,
    lowLevelThreshold = 25,
    almostFullThreshold = 75,
    highLevelThreshold = 80,
    deadWaterLevel = 5,
    deviceName,
    onClick,
    selected = false,
    volumeLabel,
    status,
    lastComm,
}) => {
    const [displayLevel, setDisplayLevel] = useState(level);

    useEffect(() => {
        setDisplayLevel(level);
    }, [level]);

    const isOffline = status === "offline";
    const isLow = displayLevel < lowLevelThreshold;
    const isAlmostFull = !isLow && displayLevel >= almostFullThreshold && displayLevel < highLevelThreshold;
    const isHigh = displayLevel >= highLevelThreshold;
    const isCritical = isLow || isHigh; // only flash on low (<25%) and full (>=80%)

    return (
        <div
            onClick={onClick}
            className={`flex flex-col items-center p-6 neu-card-sm bg-[#e8eef3] rounded-3xl transition-all duration-300 h-full ${
                isOffline ? "opacity-80 grayscale-[30%]" : ""
            } ${onClick ? "cursor-pointer hover:scale-[1.02]" : ""} ${
                selected ? "ring-2 ring-primary  scale-[1.02]" : ""
            }`}
        >
            {deviceName && (
                status || lastComm ? (
                    <div className="w-full flex items-center justify-between mb-2 flex-shrink-0">
                        <div className="w-[80px] flex justify-start">
                            {status && (
                                <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[9px] font-black capitalize ${
                                    status === "online"
                                        ? "bg-emerald-500/10 text-emerald-600 border border-emerald-500/20"
                                        : "bg-red-500/10 text-red-600 border border-red-500/20"
                                }`}>
                                    <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" />
                                    {status}
                                </span>
                            )}
                        </div>
                        <div className="px-3 py-1.5 neu-badge rounded-xl flex items-center gap-2 flex-shrink-0">
                            <div className="w-1.5 h-1.5 rounded-full bg-cyan-500 animate-pulse" />
                            <span className="text-[#3d4468] font-black uppercase tracking-widest text-[9px]">
                                {deviceName}
                            </span>
                        </div>
                        <div className="w-[80px] flex justify-end">
                            {lastComm && (
                                <span className="text-[9px] text-[#9499b7]/80 font-bold tracking-tight uppercase whitespace-nowrap">
                                    {lastComm}
                                </span>
                            )}
                        </div>
                    </div>
                ) : (
                    <div className="mb-6 px-4 py-1.5 neu-badge rounded-xl flex items-center gap-2">
                        <div className="w-2 h-2 rounded-full bg-cyan-500 animate-pulse" />
                        <span className="text-[#3d4468] font-black uppercase tracking-widest text-[10px]">
                            {deviceName}
                        </span>
                    </div>
                )
            )}

            <div className="relative pt-10 pb-6 px-10">
                {/* Entrance Pipe (Top) - Neumorphic Style */}
                <div className="absolute top-0 right-14 w-10 h-14 z-0">
                    <svg viewBox="0 0 50 100" className="w-full h-full drop-">
                        <path
                            d="M 25 0 V 40"
                            stroke={isOffline ? "#9499b7" : "#0077BE"}
                            strokeWidth="12"
                            strokeLinecap="round"
                            fill="none"
                        />
                        <path
                            d="M 15 40 H 35"
                            stroke={isOffline ? "#6c7293" : "#005A8C"}
                            strokeWidth="4"
                            fill="none"
                        />
                        {!isOffline && level < 98 && (
                            <motion.circle
                                cx="25"
                                cy="50"
                                r="3"
                                fill="#00BFFF"
                                animate={{ y: [0, 60], opacity: [1, 0], scale: [1, 1.5] }}
                                transition={{ duration: 0.8, repeat: Infinity, ease: "easeIn" }}
                            />
                        )}
                    </svg>
                </div>

                {/* Exit (outlet) pipe removed per design request */}

                {/* Tank Body - Neumorphic Pressed Effect */}
                <div className="relative w-44 h-60 neu-pressed rounded-t-[70px] rounded-b-2xl overflow-hidden border border-white/40">

                    {/* Internal Glow for Alerts */}
                    <AnimatePresence>
                        {!isOffline && isCritical && (
                            <motion.div
                                initial={{ opacity: 0 }}
                                animate={{ opacity: [0, 0.2, 0] }}
                                transition={{ duration: 1, repeat: Infinity }}
                                className={`absolute inset-0 z-0 ${isHigh ? "bg-red-400" : "bg-orange-400"}`}
                            />
                        )}
                    </AnimatePresence>

                    {/* Water Body */}
                    <motion.div
                        initial={{ height: 0 }}
                        animate={{ height: `${displayLevel}%` }}
                        transition={{ type: "spring", damping: 20, stiffness: 40 }}
                        className={`absolute bottom-0 left-0 right-0 z-10 ${
                            isOffline
                                ? "bg-gradient-to-t from-slate-500 to-slate-400"
                                : isHigh
                                ? "bg-gradient-to-t from-red-600 to-red-400"
                                : isAlmostFull
                                ? "bg-gradient-to-t from-orange-500 to-orange-300"
                                : isLow
                                ? "bg-gradient-to-t from-orange-600 to-orange-400"
                                : "bg-gradient-to-t from-cyan-600 to-cyan-400"
                        } transition-colors duration-500`}
                    >
                        {/* Wave Surface */}
                        <div className="absolute top-0 left-0 right-0 h-4 -translate-y-1/2 overflow-hidden">
                            <motion.svg
                                viewBox="0 0 100 20"
                                preserveAspectRatio="none"
                                className="w-[200%] h-full fill-white opacity-25"
                                animate={{ x: ["-50%", "0%"] }}
                                transition={{ duration: 2.2, repeat: Infinity, ease: "linear" }}
                            >
                                <path d="M 0 10 Q 25 0 50 10 T 100 10 T 150 10 T 200 10 L 200 20 L 0 20 Z" />
                            </motion.svg>
                        </div>

                        {/* Bubbles */}
                        {!isOffline && [...Array(4)].map((_, i) => (
                            <motion.div
                                key={i}
                                className="absolute w-1.5 h-1.5 bg-white/30 rounded-full"
                                animate={{
                                    y: [-10, -160],
                                    opacity: [0, 0.5, 0],
                                    scale: [0.5, 1, 0.5],
                                }}
                                transition={{
                                    duration: 2 + i,
                                    repeat: Infinity,
                                    delay: i * 0.5,
                                }}
                                style={{
                                    left: `${20 + i * 20}%`,
                                    bottom: "2%",
                                }}
                            />
                        ))}
                    </motion.div>

                    {/* Volume Label inside tank */}
                    {(volumeLabel || isOffline) && (
                        <div className="absolute inset-0 flex items-center justify-center z-30 pointer-events-none">
                            <span className="text-[#FFFDF7] font-black text-xl tracking-tight"
                                style={{ textShadow: '0 0 4px rgba(0,0,0,0.9), 0 1px 6px rgba(0,0,0,0.8), 0 -1px 6px rgba(0,0,0,0.8)' }}>
                                {isOffline ? "OFFLINE" : volumeLabel}
                            </span>
                        </div>
                    )}

                    {/* Dead Storage Zone */}
                    <div
                        className="absolute bottom-0 left-0 right-0 bg-[#2d1e12]/60 z-20 border-t border-white/5 backdrop-blur-[1px]"
                        style={{ height: `${deadWaterLevel}%` }}
                    >
                        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                            <span className="text-[6px] text-[#FFFDF7]/30 font-black tracking-widest uppercase">Dead Zone</span>
                        </div>
                    </div>

                    {/* Level Markers */}
                    <div className="absolute inset-y-6 right-2 w-4 flex flex-col justify-between text-[8px] text-ocean-deep/30 font-black z-30">
                        {[100, 75, 50, 25, 0].map(m => <span key={m}>{m}</span>)}
                    </div>

                    {/* Inner Shadow Mesh */}
                    <div className="absolute inset-0-[inset_4px_4px_12px_rgba(0,0,0,0.1),inset_-4px_-4px_12px_rgba(255,255,255,0.7)] pointer-events-none z-40" />
                </div>

                {/* Level Indicator - Raised Neumorphic */}
                <div className="mt-8 flex flex-col items-center">
                    <div
                        className={`px-5 py-3 rounded-2xl neu-raised flex items-center gap-3 transition-colors duration-300 ${
                            isOffline
                                ? "text-gray-500"
                                : isHigh ? "text-red-600" : isAlmostFull ? "text-orange-500" : isLow ? "text-orange-600" : "text-ocean-blue"
                        }`}
                    >
                        {isOffline ? (
                            <WifiOff className="w-5 h-5 text-gray-400" />
                        ) : isCritical ? (
                            <AlertTriangle className="w-5 h-5 " />
                        ) : (
                            <Droplets className="w-5 h-5 text-cyan-500 drop-" />
                        )}
                        <div className="flex flex-col items-start leading-none">
                            <span className="text-2xl font-black tracking-tighter italic">
                                {isOffline ? (
                                    "OFFLINE"
                                ) : (
                                    <>
                                        {displayLevel.toFixed(1)}
                                        <span className="text-xs ml-0.5 not-italic opacity-60 font-bold">{unit}</span>
                                    </>
                                )}
                            </span>
                            <span className="text-[9px] font-black uppercase opacity-50 tracking-tighter">
                                {isOffline ? "STATUS" : title}
                            </span>
                        </div>
                    </div>
                </div>

                {/* Floating Warning Badges */}
                <AnimatePresence>
                    {!isOffline && isHigh && (
                        <motion.div
                            initial={{ opacity: 0, scale: 0.5, y: 10 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.5, y: 10 }}
                            className="absolute -top-4 left-1/2 -translate-x-1/2 bg-red-600 text-white px-4 py-1 rounded-full text-[9px] font-black  flex items-center gap-2 whitespace-nowrap z-50 border-2 border-white"
                        >
                            <AlertTriangle className="w-3 h-3" />
                            OVERFLOW
                        </motion.div>
                    )}
                    {!isOffline && isAlmostFull && (
                        <motion.div
                            initial={{ opacity: 0, scale: 0.5, y: 10 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.5, y: 10 }}
                            className="absolute -top-4 left-1/2 -translate-x-1/2 bg-orange-500 text-white px-4 py-1 rounded-full text-[9px] font-black  flex items-center gap-2 whitespace-nowrap z-50 border-2 border-white"
                        >
                            <AlertTriangle className="w-3 h-3" />
                            ALMOST FULL
                        </motion.div>
                    )}
                    {!isOffline && isLow && (
                        <motion.div
                            initial={{ opacity: 0, scale: 0.5, y: 10 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.5, y: 10 }}
                            className="absolute -top-4 left-1/2 -translate-x-1/2 bg-orange-500 text-white px-4 py-1 rounded-full text-[9px] font-black  flex items-center gap-2 whitespace-nowrap z-50 border-2 border-white"
                        >
                            <AlertTriangle className="w-3 h-3" />
                            LOW WATER
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>
        </div>
    );
};

export default WaterTank;
