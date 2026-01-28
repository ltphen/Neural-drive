'use client';

import { useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { TABLE_TEMPLATES, type TableTemplate } from '@/lib/api/aiTables';
import { cn } from '@/lib/utils';
import { Search, Sparkles, LayoutTemplate } from 'lucide-react';

interface TemplateSelectorProps {
  selectedTemplate: TableTemplate | null;
  onSelect: (template: TableTemplate | null) => void;
  disabled?: boolean;
}

const CATEGORIES = ['All', 'Finance', 'Legal', 'HR', 'Healthcare', 'General'];

export function TemplateSelector({ selectedTemplate, onSelect, disabled }: TemplateSelectorProps) {
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState('All');

  const filteredTemplates = TABLE_TEMPLATES.filter((template) => {
    const matchesSearch = search === '' ||
      template.name.toLowerCase().includes(search.toLowerCase()) ||
      template.description.toLowerCase().includes(search.toLowerCase());

    const matchesCategory = activeCategory === 'All' || template.category === activeCategory;

    return matchesSearch && matchesCategory;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1">
        <label className="text-base font-semibold text-gray-900">
          Start from Template
        </label>
        <p className="text-sm text-gray-500">
          Choose a pre-built template to get started quickly or define your own schema.
        </p>
      </div>

      <div className="space-y-4">
        {/* Search and Filter */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
            <Input
              type="text"
              placeholder="Search templates..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 bg-white"
              disabled={disabled}
            />
          </div>
          <div className="flex gap-1 overflow-x-auto pb-1 sm:pb-0 no-scrollbar">
            {CATEGORIES.map((category) => (
              <button
                key={category}
                type="button"
                onClick={() => setActiveCategory(category)}
                disabled={disabled}
                className={cn(
                  'px-3 py-2 text-sm rounded-md whitespace-nowrap transition-all border',
                  activeCategory === category
                    ? 'bg-green-50 border-green-200 text-green-700 font-medium'
                    : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50 hover:border-gray-300'
                )}
              >
                {category}
              </button>
            ))}
          </div>
        </div>

        {/* Templates Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Start from Scratch Option */}
          <button
            type="button"
            onClick={() => onSelect(null)}
            disabled={disabled}
            className={cn(
              'group relative flex flex-col p-5 rounded-xl border-2 text-left transition-all hover:shadow-sm',
              selectedTemplate === null
                ? 'border-green-600 bg-green-50/50 ring-2 ring-green-600 ring-offset-2'
                : 'border-dashed border-gray-300 hover:border-green-400 hover:bg-green-50/30',
              disabled && 'opacity-50 cursor-not-allowed'
            )}
          >
            <div className="flex items-start justify-between mb-3">
              <div className={cn(
                'w-12 h-12 rounded-lg flex items-center justify-center text-xl shadow-sm transition-colors',
                selectedTemplate === null ? 'bg-green-600 text-white' : 'bg-white text-green-600 border border-gray-100 group-hover:bg-green-600 group-hover:text-white'
              )}>
                <Sparkles className="w-6 h-6" />
              </div>
              {selectedTemplate === null && (
                <span className="flex h-2 w-2 rounded-full bg-green-600 animate-pulse" />
              )}
            </div>

            <div>
              <h3 className={cn(
                'font-semibold text-lg mb-1',
                selectedTemplate === null ? 'text-green-900' : 'text-gray-900'
              )}>
                Start from Scratch
              </h3>
              <p className="text-sm text-gray-500 line-clamp-2">
                Create a completely custom table with your own columns and extraction rules.
              </p>
            </div>
          </button>

          {filteredTemplates.map((template) => (
            <TemplateCard
              key={template.id}
              template={template}
              isSelected={selectedTemplate?.id === template.id}
              onSelect={() => onSelect(template)}
              disabled={disabled}
            />
          ))}
        </div>

        {filteredTemplates.length === 0 && (
          <div className="flex flex-col items-center justify-center py-12 text-center text-gray-500">
            <LayoutTemplate className="w-12 h-12 text-gray-300 mb-3" />
            <p className="text-lg font-medium text-gray-900">No templates found</p>
            <p className="text-sm">Try adjusting your search or category filter</p>
          </div>
        )}
      </div>
    </div>
  );
}

interface TemplateCardProps {
  template: TableTemplate;
  isSelected: boolean;
  onSelect: () => void;
  disabled?: boolean;
}

function TemplateCard({ template, isSelected, onSelect, disabled }: TemplateCardProps) {
  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={disabled}
      className={cn(
        'group relative flex flex-col p-5 rounded-xl border text-left transition-all hover:shadow-md',
        isSelected
          ? 'border-green-600 bg-green-50/50 ring-2 ring-green-600 ring-offset-2'
          : 'border-gray-200 bg-white hover:border-green-300 hover:bg-gray-50/50',
        disabled && 'opacity-50 cursor-not-allowed'
      )}
    >
      <div className="flex items-start justify-between mb-3">
        <div className={cn(
          'w-12 h-12 rounded-lg flex items-center justify-center text-2xl shadow-sm transition-transform group-hover:scale-105',
          isSelected ? 'bg-white' : 'bg-gray-50'
        )}>
          {template.icon}
        </div>
        {isSelected && (
          <span className="flex h-2 w-2 rounded-full bg-green-600" />
        )}
      </div>

      <div className="flex-1">
        <div className="flex items-center gap-2 mb-1">
          <h3 className={cn(
            'font-semibold text-gray-900',
            isSelected && 'text-green-900'
          )}>
            {template.name}
          </h3>
          <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 border border-gray-200">
            {template.category}
          </span>
        </div>

        <p className="text-sm text-gray-500 mb-4 line-clamp-2 min-h-[40px]">
          {template.description}
        </p>

        <div className="flex flex-wrap gap-1.5">
          {template.columns.slice(0, 3).map((col, idx) => (
            <span
              key={idx}
              className="text-[10px] px-1.5 py-0.5 rounded bg-gray-50 text-gray-500 border border-gray-100"
            >
              {col.name}
            </span>
          ))}
          {template.columns.length > 3 && (
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-gray-50 text-gray-400 border border-gray-100">
              +{template.columns.length - 3}
            </span>
          )}
        </div>
      </div>
    </button>
  );
}

// Export for use in creation modal
export function TemplatePreview({ template }: { template: TableTemplate }) {
  return (
    <Card className="p-5 border-green-100 bg-green-50/30">
      <div className="flex items-start gap-4 mb-6">
        <div className="w-12 h-12 rounded-xl bg-white shadow-sm flex items-center justify-center text-2xl border border-green-100">
          {template.icon}
        </div>
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h3 className="font-semibold text-gray-900 text-lg">{template.name}</h3>
            <span className="text-xs px-2 py-0.5 rounded-full bg-green-100 text-green-700 font-medium">
              {template.category}
            </span>
          </div>
          <p className="text-sm text-gray-600">{template.description}</p>
        </div>
      </div>

      <div className="space-y-3">
        <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wider pl-1">Included Columns ({template.columns.length})</h4>
        <div className="grid grid-cols-2 gap-2">
          {template.columns.map((col, idx) => (
            <div key={idx} className="flex items-center justify-between text-sm p-2 rounded-md bg-white border border-green-100 shadow-sm">
              <span className="text-gray-700 font-medium truncate mr-2" title={col.name}>
                {col.name}
                {col.required && <span className="text-red-500 ml-0.5" title="Required">*</span>}
              </span>
              <span className="text-[10px] font-mono text-gray-500 bg-gray-50 px-1.5 py-0.5 rounded border border-gray-100 uppercase">
                {col.data_type}
              </span>
            </div>
          ))}
        </div>
      </div>
    </Card>
  );
}
