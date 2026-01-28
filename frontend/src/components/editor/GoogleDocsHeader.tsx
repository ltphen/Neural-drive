'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Icon } from '@iconify/react';
import { Avatar, AvatarFallback, AvatarImage } from '../ui/Avatar';
import { MenuBar, MenuTrigger, MenuItem, MenuSeparator } from '../ui/Menubar';
import { Editor } from '@tiptap/react';

interface GoogleDocsHeaderProps {
    documentName: string;
    onNameChange: (name: string) => void;
    onSave?: () => void;
    isSaving?: boolean;
    hasUnsavedChanges?: boolean;
    editor?: Editor | null;
    onGenerate?: (prompt: string) => void;
    onToggleSidebar?: () => void;
    onMove?: () => void;
}

export function GoogleDocsHeader({
    documentName,
    onNameChange,
    onSave,
    isSaving,
    hasUnsavedChanges,
    editor,
    onGenerate,
    onToggleSidebar,
    onMove,
}: GoogleDocsHeaderProps) {
    const [isEditingName, setIsEditingName] = useState(false);
    const [tempName, setTempName] = useState(documentName);

    const handleNameSubmit = () => {
        if (tempName.trim()) {
            onNameChange(tempName.trim());
        } else {
            setTempName(documentName);
        }
        setIsEditingName(false);
    };

    const handlePrint = () => {
        window.print();
    };

    return (
        <div className="flex flex-col border-b bg-background px-4 pb-1 pt-2 print:hidden">
            <div className="flex items-center justify-between">
                {/* Left Section: Icon + Title + Menu */}
                <div className="flex items-center gap-4">
                    {/* Document Icon */}
                    <div className="flex items-center justify-center h-10 w-10 bg-[#1b9405] rounded text-white cursor-pointer hover:brightness-95 transition-all">
                        <Icon icon="ph:file-text-bold" className="h-6 w-6" />
                    </div>

                    <div className="flex flex-col">
                        {/* Document Title */}
                        <div className="flex items-center gap-2 h-7">
                            {isEditingName ? (
                                <Input
                                    value={tempName}
                                    onChange={(e) => setTempName(e.target.value)}
                                    onBlur={handleNameSubmit}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') handleNameSubmit();
                                        if (e.key === 'Escape') {
                                            setTempName(documentName);
                                            setIsEditingName(false);
                                        }
                                    }}
                                    className="h-6 text-lg font-medium border-transparent hover:border-border focus:border-primary px-1 -ml-1 w-64"
                                    autoFocus
                                />
                            ) : (
                                <h1
                                    onClick={() => {
                                        setTempName(documentName);
                                        setIsEditingName(true);
                                    }}
                                    className="text-lg font-medium text-foreground cursor-pointer px-1 -ml-1 rounded hover:bg-black/5 truncate max-w-[400px]"
                                    title={documentName}
                                >
                                    {documentName}
                                </h1>
                            )}

                            {/* Cloud Status Icon */}
                            <div className="ml-2 text-muted-foreground" title={isSaving ? "Saving..." : hasUnsavedChanges ? "Unsaved changes" : "All changes saved"}>
                                {isSaving ? (
                                    <Icon icon="ph:spinner" className="animate-spin h-5 w-5" />
                                ) : hasUnsavedChanges ? (
                                    <Icon icon="ph:cloud-warning" className="h-5 w-5" />
                                ) : (
                                    <Icon icon="ph:cloud-check" className="h-5 w-5" />
                                )}
                            </div>
                        </div>

                        {/* Functional Menu Bar */}
                        <MenuBar>
                            <MenuTrigger label="File">
                                <MenuItem onClick={onSave} icon={<Icon icon="ph:floppy-disk" />} shortcut="Cmd+S" disabled={isSaving}>
                                    Save
                                </MenuItem>
                                <MenuItem onClick={onMove} icon={<Icon icon="ph:folder-notch-plus" />}>
                                    Move to Folder
                                </MenuItem>
                                <MenuSeparator />
                                <MenuItem onClick={handlePrint} icon={<Icon icon="ph:printer" />} shortcut="Cmd+P">
                                    Print
                                </MenuItem>
                            </MenuTrigger>

                            <MenuTrigger label="Edit">
                                <MenuItem
                                    onClick={() => editor?.chain().focus().undo().run()}
                                    disabled={!editor?.can().undo()}
                                    icon={<Icon icon="ph:arrow-u-up-left" />}
                                    shortcut="Cmd+Z"
                                >
                                    Undo
                                </MenuItem>
                                <MenuItem
                                    onClick={() => editor?.chain().focus().redo().run()}
                                    disabled={!editor?.can().redo()}
                                    icon={<Icon icon="ph:arrow-u-up-right" />}
                                    shortcut="Cmd+Y"
                                >
                                    Redo
                                </MenuItem>
                                <MenuSeparator />
                                <MenuItem
                                    onClick={() => editor?.chain().focus().selectAll().run()}
                                    icon={<Icon icon="ph:selection-all" />}
                                    shortcut="Cmd+A"
                                >
                                    Select All
                                </MenuItem>
                            </MenuTrigger>

                            <MenuTrigger label="View">
                                <MenuItem onClick={onToggleSidebar} icon={<Icon icon="ph:sidebar" />}>
                                    Toggle Context Sidebar
                                </MenuItem>
                            </MenuTrigger>

                            <MenuTrigger label="AI">
                                <MenuItem
                                    onClick={() => onGenerate?.("Continue writing, continuing the flow of the document.")}
                                    icon={<Icon icon="ph:magic-wand" />}
                                >
                                    Continue Writing
                                </MenuItem>
                                <MenuItem
                                    onClick={() => onGenerate?.("Summarize the above content into a concise paragraph.")}
                                    icon={<Icon icon="ph:text-align-justify" />}
                                >
                                    Summarize Selection
                                </MenuItem>
                                <MenuItem
                                    onClick={() => onGenerate?.("Fix grammar and improve clarity for the selected text.")}
                                    icon={<Icon icon="ph:check-circle" />}
                                >
                                    Fix Grammar
                                </MenuItem>
                            </MenuTrigger>

                            <MenuTrigger label="Help">
                                <MenuItem onClick={() => window.open('https://support.google.com/docs', '_blank')} icon={<Icon icon="ph:question" />}>
                                    Help
                                </MenuItem>
                            </MenuTrigger>
                        </MenuBar>
                    </div>
                </div>

                {/* Right Section: Actions */}
                <div className="flex items-center gap-3">
                    <Button variant="ghost" size="icon" className="text-muted-foreground hover:bg-black/5 rounded-full h-10 w-10">
                        <Icon icon="ph:clock-counter-clockwise" className="h-6 w-6" />
                    </Button>

                    <Button variant="ghost" size="icon" className="text-muted-foreground hover:bg-black/5 rounded-full h-10 w-10">
                        <Icon icon="ph:chat-teardrop-text" className="h-6 w-6" />
                    </Button>

                    <div className="h-8 w-px bg-border mx-1" />

                    <Button className="gap-2 bg-[#C2E7FF] text-[#001D35] hover:bg-[#C2E7FF]/80 border-none rounded-full h-10 px-6 font-medium shadow-none">
                        <Icon icon="ph:lock-key" className="h-4 w-4" />
                        Share
                    </Button>

                    <Avatar className="h-9 w-9 border border-border">
                        <AvatarImage src="https://api.dicebear.com/7.x/avataaars/svg?seed=Felix" />
                        <AvatarFallback>AD</AvatarFallback>
                    </Avatar>
                </div>
            </div>
        </div>
    );
}
