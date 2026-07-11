import { useEffect, useRef } from "react";
import lottie from "lottie-web";
import { defineElement } from "@lordicon/element";

// Register the element
defineElement(lottie.loadAnimation);

export type LordIconTrigger = "hover" | "click" | "loop" | "loop-on-hover" | "morph" | "boomerang";

export interface LordIconProps {
    src: string;
    trigger?: LordIconTrigger;
    colors?: {
        primary?: string;
        secondary?: string;
        tertiary?: string;
        quaternary?: string;
    };
    size?: number;
    className?: string;
    delay?: number;
}

export const LordIcon = ({
    src,
    trigger = "hover",
    colors,
    size = 24,
    className = "",
    delay,
}: LordIconProps) => {
    const iconRef = useRef<any>(null);

    useEffect(() => {
        if (iconRef.current) {
            // Format colors string for Lordicon
            // Example: "primary:#121331,secondary:#08a88a"
            const colorString = Object.entries(colors || {})
                .map(([key, value]) => `${key}:${value}`)
                .join(",");

            if (colorString) {
                iconRef.current.setAttribute("colors", colorString);
            }
        }
    }, [colors]);

    return (
        <div className={`flex items-center justify-center ${className}`} style={{ width: size, height: size }}>
            <lord-icon
                ref={iconRef}
                src={src}
                trigger={trigger}
                delay={delay}
                style={{ width: "100%", height: "100%" }}
            />
        </div>
    );
};

// Add type definition for custom element
declare global {
    namespace JSX {
        interface IntrinsicElements {
            "lord-icon": React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement> & {
                src?: string;
                trigger?: string;
                colors?: string;
                delay?: number;
            };
        }
    }
}
