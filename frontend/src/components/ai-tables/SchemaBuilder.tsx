'use client';

import { useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { EXTRACTION_MODELS, type ColumnDefinition, type ExtractionModel } from '@/lib/api/aiTables';
import { Cpu } from 'lucide-react';

interface SchemaBuilderProps {
  columns: ColumnDefinition[];
  onChange: (columns: ColumnDefinition[]) => void;
  disabled?: boolean;
}

const DATA_TYPES = [
  { value: 'text', label: 'Text', description: 'Free text content' },
  { value: 'number', label: 'Number', description: 'Numeric values' },
  { value: 'date', label: 'Date', description: 'Date values (YYYY-MM-DD)' },
  { value: 'boolean', label: 'Boolean', description: 'Yes/No values' },
  { value: 'list', label: 'List', description: 'Multiple values' },
  { value: 'enum', label: 'Enum', description: 'Fixed set of options' },
  { value: 'currency', label: 'Currency', description: 'Money amounts' },
  { value: 'email', label: 'Email', description: 'Email addresses' },
  { value: 'url', label: 'URL', description: 'Web addresses' },
];

export function SchemaBuilder({ columns, onChange, disabled }: SchemaBuilderProps) {
  const [editingColumn, setEditingColumn] = useState<string | null>(null);

  function addColumn() {
    const newColumn: ColumnDefinition = {
      id: `col_${Date.now()}`,
      name: 'New Column',
      data_type: 'text',
      extraction_prompt: '',
      required: false,
      order: columns.length,
      extraction_model: 'auto',
    };
    onChange([...columns, newColumn]);
    setEditingColumn(newColumn.id);
  }

  function updateColumn(id: string, updates: Partial<ColumnDefinition>) {
    onChange(
      columns.map((col) => (col.id === id ? { ...col, ...updates } : col))
    );
  }

  function removeColumn(id: string) {
    onChange(columns.filter((col) => col.id !== id));
    if (editingColumn === id) {
      setEditingColumn(null);
    }
  }

  function moveColumn(id: string, direction: 'up' | 'down') {
    const index = columns.findIndex((col) => col.id === id);
    if (
      (direction === 'up' && index === 0) ||
      (direction === 'down' && index === columns.length - 1)
    ) {
      return;
    }

    const newColumns = [...columns];
    const swapIndex = direction === 'up' ? index - 1 : index + 1;
    [newColumns[index], newColumns[swapIndex]] = [newColumns[swapIndex], newColumns[index]];

    // Update order values
    newColumns.forEach((col, i) => {
      col.order = i;
    });

    onChange(newColumns);
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-gray-900">Table Schema</h3>
        <Button onClick={addColumn} disabled={disabled} size="sm">
          <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          Add Column
        </Button>
      </div>

      {columns.length === 0 ? (
        <Card className="p-12 text-center border-dashed border-2 border-gray-200 bg-gray-50/50">
          <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-white flex items-center justify-center shadow-sm">
            <div className="w-10 h-10 border-2 border-dashed border-gray-300 rounded md:rounded-lg" />
          </div>
          <p className="text-gray-900 font-medium mb-1">No columns defined</p>
          <p className="text-gray-500 text-sm mb-6">Add columns to tell the AI what data to extract.</p>
          <Button onClick={addColumn} disabled={disabled} variant="outline" className="bg-white">
            Add your first column
          </Button>
        </Card>
      ) : (
        <div className="space-y-3">
          {columns.map((column, index) => (
            <Card
              key={column.id}
              className={`transition-all duration-200 ${editingColumn === column.id
                  ? 'p-6 ring-2 ring-green-500 shadow-md bg-white border-transparent'
                  : 'p-4 hover:border-green-200 hover:shadow-sm bg-white'
                }`}
            >
              {editingColumn === column.id ? (
                // Edit mode
                <div className="space-y-5">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <div>
                      <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">
                        Column Name
                      </label>
                      <Input
                        value={column.name}
                        onChange={(e) => updateColumn(column.id, { name: e.target.value })}
                        placeholder="e.g., Invoice Number"
                        disabled={disabled}
                        className="bg-gray-50/50"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">
                        Data Type
                      </label>
                      <select
                        value={column.data_type}
                        onChange={(e) =>
                          updateColumn(column.id, { data_type: e.target.value as ColumnDefinition['data_type'] })
                        }
                        className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm bg-gray-50/50 focus:ring-2 focus:ring-green-500 focus:border-transparent outline-none transition-all"
                        disabled={disabled}
                      >
                        {DATA_TYPES.map((type) => (
                          <option key={type.value} value={type.value}>
                            {type.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">
                      Extraction Prompt
                    </label>
                    <textarea
                      value={column.extraction_prompt}
                      onChange={(e) => updateColumn(column.id, { extraction_prompt: e.target.value })}
                      placeholder="Instructions for the AI to extract this field, e.g., 'Extract the invoice number from the document header'"
                      className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm min-h-[80px] bg-gray-50/50 focus:ring-2 focus:ring-green-500 focus:border-transparent outline-none transition-all"
                      disabled={disabled}
                    />
                  </div>

                  <div className="flex flex-col sm:flex-row gap-5 pt-2">
                    <div className="flex-1">
                      <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">
                        <span className="flex items-center gap-1.5">
                          <Cpu className="w-3.5 h-3.5" />
                          Extraction Model
                        </span>
                      </label>
                      <select
                        value={column.extraction_model || 'auto'}
                        onChange={(e) =>
                          updateColumn(column.id, { extraction_model: e.target.value as ExtractionModel })
                        }
                        className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm bg-gray-50/50 focus:ring-2 focus:ring-green-500 focus:border-transparent outline-none transition-all"
                        disabled={disabled}
                      >
                        {EXTRACTION_MODELS.map((model) => (
                          <option key={model.value} value={model.value}>
                            {model.label}
                          </option>
                        ))}
                      </select>
                      <p className="mt-1.5 text-xs text-gray-400">
                        {EXTRACTION_MODELS.find(m => m.value === (column.extraction_model || 'auto'))?.description}
                      </p>
                    </div>

                    <div className="flex items-start pt-6">
                      <label className="flex items-center gap-2 cursor-pointer select-none px-3 py-2 rounded-lg bg-gray-50 border border-gray-100 hover:bg-gray-100 transition-colors">
                        <input
                          type="checkbox"
                          checked={column.required}
                          onChange={(e) => updateColumn(column.id, { required: e.target.checked })}
                          className="rounded border-gray-300 text-green-600 focus:ring-green-500 w-4 h-4"
                          disabled={disabled}
                        />
                        <span className="text-sm font-medium text-gray-700">Required Field</span>
                      </label>
                    </div>
                  </div>

                  {column.data_type === 'enum' && (
                    <div className="p-4 bg-amber-50/50 rounded-lg border border-amber-100/50">
                      <label className="block text-xs font-semibold text-amber-700 uppercase tracking-wider mb-1.5">
                        Options (comma-separated)
                      </label>
                      <Input
                        value={column.enum_options?.join(', ') || ''}
                        onChange={(e) =>
                          updateColumn(column.id, {
                            enum_options: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                          })
                        }
                        placeholder="Option 1, Option 2, Option 3"
                        disabled={disabled}
                        className="bg-white border-amber-200 focus:ring-amber-500 focus:border-amber-500"
                      />
                    </div>
                  )}

                  <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
                    <Button onClick={() => setEditingColumn(null)} className="bg-green-600 hover:bg-green-700 text-white">
                      Done Editing
                    </Button>
                  </div>
                </div>
              ) : (
                // View mode
                <div className="flex items-center justify-between group">
                  <div className="flex items-center gap-4">
                    <div className="flex flex-col gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button
                        onClick={() => moveColumn(column.id, 'up')}
                        disabled={disabled || index === 0}
                        className="p-1 hover:bg-gray-100 rounded-md text-gray-400 hover:text-gray-600 disabled:opacity-0 transition-all"
                      >
                        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 15l7-7 7 7" />
                        </svg>
                      </button>
                      <button
                        onClick={() => moveColumn(column.id, 'down')}
                        disabled={disabled || index === columns.length - 1}
                        className="p-1 hover:bg-gray-100 rounded-md text-gray-400 hover:text-gray-600 disabled:opacity-0 transition-all"
                      >
                        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
                        </svg>
                      </button>
                    </div>
                    <div>
                      <div className="flex items-center gap-2.5">
                        <span className="font-semibold text-gray-900 text-base">{column.name}</span>
                        {column.required && (
                          <span className="w-1.5 h-1.5 rounded-full bg-red-400" title="Required" />
                        )}
                        <span className="text-[10px] uppercase font-bold tracking-wider text-gray-500 bg-gray-100 px-2 py-1 rounded-md border border-gray-200">
                          {column.data_type}
                        </span>
                        {column.extraction_model && column.extraction_model !== 'auto' && (
                          <span className="text-[10px] uppercase font-bold tracking-wider text-indigo-600 bg-indigo-50 px-2 py-1 rounded-md border border-indigo-100 flex items-center gap-1">
                            <Cpu className="w-3 h-3" />
                            {EXTRACTION_MODELS.find(m => m.value === column.extraction_model)?.label || 'AI Model'}
                          </span>
                        )}
                      </div>
                      {column.extraction_prompt && (
                        <p className="text-sm text-gray-500 mt-1 line-clamp-1 max-w-xl">
                          {column.extraction_prompt}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setEditingColumn(column.id)}
                      disabled={disabled}
                      className="hover:bg-green-50 hover:text-green-600"
                    >
                      Edit
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => removeColumn(column.id)}
                      disabled={disabled}
                      className="text-red-400 hover:text-red-600 hover:bg-red-50"
                    >
                      Remove
                    </Button>
                  </div>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
