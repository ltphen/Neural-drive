'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';
// Removed unused floating-ui imports

// Since we might not have floating-ui installed, we'll build a standard React state-based one for now
// to avoid dependency issues if they aren't available.

interface MenuBarProps {
    children: React.ReactNode;
    className?: string;
}

export function MenuBar({ children, className }: MenuBarProps) {
    return (
        <div className={cn("flex items-center gap-1", className)}>
            {children}
        </div>
    );
}

interface MenuTriggerProps {
    label: string;
    children: React.ReactNode;
}

export function MenuTrigger({ label, children }: MenuTriggerProps) {
    const [isOpen, setIsOpen] = React.useState(false);
    const menuRef = React.useRef<HTMLDivElement>(null);

    React.useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        }

        document.addEventListener("mousedown", handleClickOutside);
        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
        };
    }, []);

    return (
        <div className="relative" ref={menuRef}>
            <button
                onClick={() => setIsOpen(!isOpen)}
                className={cn(
                    "px-2 py-0.5 rounded transition-colors text-sm select-none",
                    isOpen ? "bg-accent text-foreground" : "text-gray-600 hover:bg-black/5 hover:text-foreground"
                )}
            >
                {label}
            </button>

            {isOpen && (
                <div className="absolute top-full left-0 mt-1 w-56 bg-white rounded-md shadow-lg border border-gray-200 py-1 z-50 flex flex-col">
                    {React.Children.map(children, (child) => {
                        // Inject close handler to children
                        if (React.isValidElement(child)) {
                            return React.cloneElement(child as React.ReactElement<any>, {
                                onClick: (e: React.MouseEvent) => {
                                    child.props.onClick?.(e);
                                    setIsOpen(false);
                                }
                            });
                        }
                        return child;
                    })}
                </div>
            )}
        </div>
    );
}

interface MenuItemProps {
    onClick?: (e: React.MouseEvent) => void;
    children: React.ReactNode;
    icon?: React.ReactNode;
    shortcut?: string;
    disabled?: boolean;
    className?: string;
}

export function MenuItem({ onClick, children, icon, shortcut, disabled, className }: MenuItemProps) {
    return (
        <button
            onClick={disabled ? undefined : onClick}
            disabled={disabled}
            className={cn(
                "w-full text-left px-3 py-1.5 text-sm flex items-center gap-2 hover:bg-gray-100 transition-colors",
                disabled && "opacity-50 cursor-not-allowed hover:bg-transparent",
                className
            )}
        >
            <span className="w-4 flex items-center justify-center text-muted-foreground">
                {icon}
            </span>
            <span className="flex-1">{children}</span>
            {shortcut && <span className="text-xs text-muted-foreground ml-2">{shortcut}</span>}
        </button>
    );
}

export function MenuSeparator() {
    return <div className="h-px bg-gray-100 my-1" />;
}
