import React from "react";
import { cn } from "@/lib/utils";

interface OceanWaveProps {
  className?: string;
  variant?: 'light' | 'dark';
}

export function OceanWave({ className, variant = 'light' }: OceanWaveProps) {
  const fillColor = variant === 'light' ? 'rgba(255, 255, 255, 0.25)' : 'rgba(14, 165, 233, 0.25)';
  
  return (
    <div className={cn("absolute bottom-0 left-0 right-0 h-16 overflow-hidden pointer-events-none z-0", className)}>
      {/* Layer 1: Deep ocean waves - 60 second cycle */}
      <svg
        className="absolute bottom-0 left-0 w-[400%] h-full"
        viewBox="0 0 1600 140"
        preserveAspectRatio="none"
        style={{ animation: "wave 60s linear infinite" }}
      >
        <path
          d="M0,70 C200,100 400,40 600,70 C800,100 1000,40 1200,70 C1400,100 1600,40 1800,70 C2000,100 2200,40 2400,70 L2400,140 L0,140 Z"
          fill={fillColor}
          opacity="0.6"
        />
      </svg>
      
      {/* Layer 2: Mid-level waves - 45 second cycle */}
      <svg
        className="absolute bottom-0 left-0 w-[350%] h-full"
        viewBox="0 0 1400 120"
        preserveAspectRatio="none"
        style={{ animation: "wave 45s linear infinite reverse" }}
      >
        <path
          d="M0,80 C175,110 350,50 525,80 C700,110 875,50 1050,80 C1225,110 1400,50 1575,80 C1750,110 1925,50 2100,80 L2100,120 L0,120 Z"
          fill={fillColor}
          opacity="0.7"
        />
      </svg>
      
      {/* Layer 3: Surface waves - 30 second cycle */}
      <svg
        className="absolute bottom-0 left-0 w-[300%] h-full"
        viewBox="0 0 1200 100"
        preserveAspectRatio="none"
        style={{ animation: "wave 30s linear infinite" }}
      >
        <path
          d="M0,90 C150,120 300,60 450,90 C600,120 750,60 900,90 C1050,120 1200,60 1350,90 C1500,120 1650,60 1800,90 L1800,100 L0,100 Z"
          fill={fillColor}
          opacity="0.8"
        />
      </svg>
      
      {/* Layer 4: Foam waves - 20 second cycle */}
      <svg
        className="absolute bottom-0 left-0 w-[250%] h-full"
        viewBox="0 0 1000 80"
        preserveAspectRatio="none"
        style={{ animation: "wave 20s linear infinite reverse" }}
      >
        <path
          d="M0,95 C125,110 250,80 375,95 C500,110 625,80 750,95 C875,110 1000,80 1125,95 C1250,110 1375,80 1500,95 L1500,80 L0,80 Z"
          fill={fillColor}
          opacity="0.9"
        />
      </svg>
      
      {/* Layer 5: Fine detail waves - 15 second cycle */}
      <svg
        className="absolute bottom-0 left-0 w-[200%] h-full"
        viewBox="0 0 800 60"
        preserveAspectRatio="none"
        style={{ animation: "wave 15s linear infinite" }}
      >
        <path
          d="M0,98 C100,105 200,90 300,98 C400,105 500,90 600,98 C700,105 800,90 900,98 C1000,105 1100,90 1200,98 L1200,60 L0,60 Z"
          fill={fillColor}
          opacity="0.95"
        />
      </svg>
    </div>
  );
}
