'use client';

import { useState, useEffect } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Spinner } from '@/components/ui/Spinner';
import { SchemaBuilder } from './SchemaBuilder';
import { aiTablesApi, type AITable, type TableRow, type ColumnDefinition } from '@/lib/api/aiTables';
import {
  Download,
  Play,
  Settings,
  Table as TableIcon,
  FileText,
  CheckCircle2,
  AlertCircle,
  MoreHorizontal,
  Zap,
  Database,
  Plus,
  Search,
  Filter,
  ArrowUpDown,
  Columns,
  Sparkles,
  ChevronDown,
  Calendar,
  Type,
  Hash,
  List,
  Link as LinkIcon,
  CheckSquare,
  DollarSign,
  Mail,
  Loader2,
  RefreshCw,
  Eye
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';

// --- Types & Constants ---

interface AITableViewProps {
  tableId: string;
}

const DATA_TYPE_ICONS: Record<string, React.ReactNode> = {
  text: <Type className="w-3.5 h-3.5" />,
  number: <Hash className="w-3.5 h-3.5" />,
  date: <Calendar className="w-3.5 h-3.5" />,
  boolean: <CheckSquare className="w-3.5 h-3.5" />,
  list: <List className="w-3.5 h-3.5" />,
  enum: <List className="w-3.5 h-3.5" />, // Or a dropdown icon
  currency: <DollarSign className="w-3.5 h-3.5" />,
  email: <Mail className="w-3.5 h-3.5" />,
  url: <LinkIcon className="w-3.5 h-3.5" />,
};

// --- Sub-Components ---

function SchemaEditorModal({
  table,
  tableId,
  isOpen,
  onClose,
  onSave,
}: {
  table: AITable;
  tableId: string;
  isOpen: boolean;
  onClose: () => void;
  onSave: () => Promise<void>;
}) {
  const [localColumns, setLocalColumns] = useState<ColumnDefinition[]>(table.columns);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setLocalColumns(table.columns);
  }, [table.columns, isOpen]);

  const handleSave = async () => {
    try {
      setSaving(true);
      const existingIds = new Set(table.columns.map(c => c.id));
      const newIds = new Set(localColumns.map(c => c.id));

      // 1. Add new columns
      for (const col of localColumns) {
        if (!existingIds.has(col.id)) {
          await aiTablesApi.addColumn(tableId, {
            name: col.name,
            data_type: col.data_type,
            extraction_prompt: col.extraction_prompt,
            required: col.required,
            description: col.description,
            enum_options: col.enum_options,
          });
        }
      }

      // 2. Delete removed columns
      for (const col of table.columns) {
        if (!newIds.has(col.id)) {
          await aiTablesApi.deleteColumn(tableId, col.id);
        }
      }

      // 3. Update existing columns
      for (const col of localColumns) {
        if (existingIds.has(col.id)) {
          const oldCol = table.columns.find(c => c.id === col.id);
          // Simple dirty check
          if (oldCol && (
            oldCol.name !== col.name ||
            oldCol.extraction_prompt !== col.extraction_prompt ||
            oldCol.required !== col.required ||
            oldCol.data_type !== col.data_type
          )) {
            await aiTablesApi.updateColumn(tableId, col.id, {
              name: col.name,
              extraction_prompt: col.extraction_prompt,
              required: col.required,
            });
          }
        }
      }

      await onSave();
      onClose();
    } catch (err) {
      console.error('Failed to save schema:', err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Edit Table Schema"
      size="2xl"
      className="h-[85vh] flex flex-col p-0"
    >
      <div className="flex-1 overflow-y-auto p-6 bg-gray-50/50">
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-1">
          <SchemaBuilder
            columns={localColumns}
            onChange={setLocalColumns}
            disabled={saving}
          />
        </div>
      </div>
      <div className="p-4 border-t border-gray-100 bg-white flex justify-end gap-3 shrink-0 rounded-b-xl">
        <Button variant="outline" onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button onClick={handleSave} disabled={saving} className="bg-green-600 hover:bg-green-700 text-white min-w-[100px]">
          {saving ? (
            <>
              <Spinner size="sm" className="mr-2 text-white" />
              Saving...
            </>
          ) : (
            'Save Changes'
          )}
        </Button>
      </div>
    </Modal>
  );
}

// --- Main Component ---

export function AITableView({ tableId }: AITableViewProps) {
  // Data State
  const [table, setTable] = useState<AITable | null>(null);
  const [rows, setRows] = useState<TableRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);

  // UI State
  const [showSchemaModal, setShowSchemaModal] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCell, setSelectedCell] = useState<{ rowId: string, colId: string } | null>(null);

  useEffect(() => {
    loadTable();
  }, [tableId]);

  async function loadTable() {
    try {
      setLoading(true);
      const [tableData, rowsData] = await Promise.all([
        aiTablesApi.get(tableId),
        aiTablesApi.listRows(tableId),
      ]);
      setTable(tableData);
      setRows(rowsData);
      setError(null);
    } catch (err) {
      setError('Failed to load table');
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  const handleProcessNew = async () => {
    if (processing) return;
    try {
      setProcessing(true);
      await aiTablesApi.processDocuments(tableId, []);
      await loadTable(); // Reload to see new rows/statuses
    } catch (err) {
      console.error('Processing failed:', err);
    } finally {
      setProcessing(false);
    }
  };

  const handleExport = async () => {
    try {
      const blob = await aiTablesApi.exportCsv(tableId);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${table?.name || 'export'}_${new Date().toISOString().split('T')[0]}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error(err);
    }
  };

  // Cell Formatting
  function formatCellValue(value: unknown): string {
    if (value === null || value === undefined) return '';
    if (typeof value === 'boolean') return value ? 'True' : 'False';
    if (Array.isArray(value)) return value.join(', ');
    if (typeof value === 'object') return JSON.stringify(value);
    return String(value);
  }

  function getStatusConfig(status: TableRow['status']) {
    switch (status) {
      case 'completed': return { icon: CheckCircle2, color: 'text-green-500', bg: 'bg-green-50', label: 'Completed' };
      case 'processing': return { icon: Loader2, color: 'text-blue-500 animate-spin', bg: 'bg-blue-50', label: 'Processing' };
      case 'failed': return { icon: AlertCircle, color: 'text-red-500', bg: 'bg-red-50', label: 'Failed' };
      case 'review_needed': return { icon: Eye, color: 'text-amber-500', bg: 'bg-amber-50', label: 'Review' };
      default: return { icon: MoreHorizontal, color: 'text-gray-400', bg: 'bg-gray-100', label: 'Pending' };
    }
  }

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-gray-50/50">
        <div className="flex flex-col items-center gap-4">
          <div className="relative">
            <div className="w-12 h-12 rounded-xl bg-green-100 animate-pulse" />
            <div className="absolute inset-0 flex items-center justify-center">
              <Loader2 className="w-6 h-6 text-green-600 animate-spin" />
            </div>
          </div>
          <p className="text-sm font-medium text-gray-500">Loading your data...</p>
        </div>
      </div>
    );
  }

  if (error || !table) {
    return (
      <div className="flex flex-col items-center justify-center py-20 bg-gray-50 rounded-lg border border-dashed border-gray-200 m-8">
        <AlertCircle className="w-10 h-10 text-red-400 mb-3" />
        <p className="text-gray-900 font-medium mb-1">Unable to load table</p>
        <Button onClick={loadTable} variant="outline" className="mt-4">Retry Connection</Button>
      </div>
    );
  }

  const filteredRows = rows.filter(row => {
    if (!searchTerm) return true;
    const term = searchTerm.toLowerCase();
    return (
      row.document_name?.toLowerCase().includes(term) ||
      Object.values(row.extracted_values).some(val => String(val.value).toLowerCase().includes(term))
    );
  });

  return (
    <div className="flex flex-col h-[calc(100vh-64px)] bg-white">
      {/* 1. Top Action Toolbar */}
      <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between shrink-0 bg-white z-20">
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-green-500 to-green-600 flex items-center justify-center text-white shadow-lg shadow-green-200/50">
            <TableIcon className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-gray-900 tracking-tight leading-none">{table.name}</h1>
            <p className="text-xs text-gray-500 mt-1.5 flex items-center gap-2">
              <span className="font-medium text-gray-700">{rows.length}</span> Records
              <span className="w-1 h-1 rounded-full bg-gray-300" />
              <span className="font-medium text-gray-700">{table.columns.length}</span> Attributes
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative group">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 group-focus-within:text-green-500 transition-colors" />
            <Input
              placeholder="Search records..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 w-64 h-9 bg-gray-50 border-transparent hover:bg-white hover:border-gray-200 focus:bg-white focus:border-green-500 focus:ring-green-500/20 transition-all rounded-lg text-sm"
            />
          </div>

          <div className="w-[1px] h-6 bg-gray-200 mx-2" />

          <Button
            variant="outline"
            size="sm"
            onClick={handleExport}
            className="h-9 border-gray-200 text-gray-700 hover:text-gray-900 hover:border-gray-300 hover:bg-gray-50 gap-2"
          >
            <Download className="w-4 h-4" />
            Export
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowSchemaModal(true)}
            className="h-9 border-gray-200 text-gray-700 hover:text-green-700 hover:border-green-200 hover:bg-green-50 gap-2"
          >
            <Columns className="w-4 h-4" />
            Schema
          </Button>

          <Button
            onClick={handleProcessNew}
            disabled={processing}
            className={cn(
              "h-9 gap-2 shadow-sm transition-all text-white",
              processing
                ? "bg-green-100 text-green-700 hover:bg-green-100"
                : "bg-green-600 hover:bg-green-700 hover:shadow-green-200"
            )}
          >
            {processing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4 fill-current" />}
            {processing ? 'Processing...' : 'Run Extraction'}
          </Button>
        </div>
      </div>

      {/* 2. Main Data Grid */}
      <div className="flex-1 overflow-auto bg-gray-50/50">
        <div className="min-w-full inline-block align-middle">
          <div className="border-b border-gray-200">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-white sticky top-0 z-10 shadow-sm shadow-gray-100">
                <tr>
                  {/* Fixed Actions Column */}
                  <th scope="col" className="w-[120px] px-6 py-3 text-left bg-white border-b border-gray-200">
                    <span className="text-[10px] items-center gap-1 flex font-semibold text-gray-400 uppercase tracking-wider select-none">
                      Document
                    </span>
                  </th>

                  {/* Status Column */}
                  <th scope="col" className="w-[100px] px-3 py-3 text-center bg-white border-b border-gray-200">
                    <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider select-none">
                      Status
                    </span>
                  </th>

                  {/* Dynamic Data Columns */}
                  {table.columns.map((col) => (
                    <th
                      key={col.id}
                      scope="col"
                      className="px-4 py-3 text-left bg-white border-b border-gray-200 group cursor-pointer hover:bg-gray-50 transition-colors min-w-[180px] max-w-[400px]"
                      onClick={() => setShowSchemaModal(true)}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 truncate">
                          <div className="p-1 rounded bg-gray-100 text-gray-500 group-hover:bg-white group-hover:text-green-600 transition-colors shrink-0">
                            {DATA_TYPE_ICONS[col.data_type] || <Type className="w-3.5 h-3.5" />}
                          </div>
                          <span className="text-xs font-semibold text-gray-700 group-hover:text-gray-900 transition-colors truncate">
                            {col.name}
                          </span>
                          {col.required && <div className="w-1 h-1 rounded-full bg-red-400 shrink-0" title="Required" />}
                        </div>
                        <ChevronDown className="w-3 h-3 text-gray-300 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                      </div>
                      {/* Prompt Preview Tooltip (Simplistic) */}
                      {col.extraction_prompt && (
                        <div className="hidden group-hover:block absolute top-full mt-1 left-0 w-64 bg-gray-900 text-white text-xs p-2 rounded shadow-xl z-50 pointer-events-none whitespace-normal">
                          {col.extraction_prompt}
                        </div>
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-100">
                {filteredRows.map((row) => (
                  <tr key={row.id} className="hover:bg-gray-50/80 transition-colors group">
                    {/* Document Name Cell */}
                    <td className="px-6 py-3 whitespace-nowrap">
                      <div className="flex items-center gap-2 max-w-[180px]" title={row.document_name}>
                        <div className="w-6 h-6 rounded bg-gray-100 flex items-center justify-center shrink-0">
                          <FileText className="w-3 h-3 text-gray-500" />
                        </div>
                        <span className="text-xs font-medium text-gray-900 truncate cursor-pointer hover:underline decoration-gray-400 underline-offset-2">
                          {row.document_name || "Untitled"}
                        </span>
                      </div>
                    </td>

                    {/* Status Cell */}
                    <td className="px-3 py-3 whitespace-nowrap text-center">
                      {(() => {
                        const config = getStatusConfig(row.status);
                        const Icon = config.icon;
                        return (
                          <div className="flex justify-center" title={config.label}>
                            {/* Compact View: Just the icon */}
                            <div className={cn("w-6 h-6 rounded-full flex items-center justify-center transition-colors", config.bg)}>
                              <Icon className={cn("w-3.5 h-3.5", config.color)} />
                            </div>
                          </div>
                        );
                      })()}
                    </td>

                    {/* Data Cells */}
                    {table.columns.map((col) => {
                      const cellData = row.extracted_values[col.id];
                      const confidence = cellData?.confidence || 0;
                      const isLowConfidence = cellData && confidence < 0.7;
                      const isSelected = selectedCell?.rowId === row.id && selectedCell?.colId === col.id;

                      return (
                        <td
                          key={col.id}
                          className={cn(
                            "px-4 py-3 text-sm text-gray-600 cursor-cell relative max-w-[400px]",
                            isSelected ? "bg-green-50/30 ring-inset ring-2 ring-green-500/50 z-10" : "",
                            isLowConfidence && !isSelected ? "bg-amber-50/30" : ""
                          )}
                          onClick={() => setSelectedCell({ rowId: row.id, colId: col.id })}
                        >
                          <div className="flex flex-col min-h-[20px] justify-center">
                            <span className={cn(
                              "truncate block w-full",
                              isLowConfidence ? "text-amber-800" : "text-gray-700",
                              !cellData?.value && "text-gray-300 italic text-xs"
                            )}>
                              {formatCellValue(cellData?.value) || "Empty"}
                            </span>

                            {/* Confidence Context (Only show on hover or low confidence) */}
                            {cellData && (
                              <div className={cn(
                                "mt-0.5 h-0.5 rounded-full w-8 bg-gray-100 transition-opacity",
                                isLowConfidence ? "opacity-100" : "opacity-0 group-hover:opacity-40"
                              )}>
                                <div
                                  className={cn(
                                    "h-full rounded-full",
                                    confidence > 0.9 ? "bg-green-500" : confidence > 0.7 ? "bg-blue-400" : "bg-red-400"
                                  )}
                                  style={{ width: `${confidence * 100}%` }}
                                />
                              </div>
                            )}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}

                {/* Empty State / No Results */}
                {filteredRows.length === 0 && (
                  <tr>
                    <td colSpan={table.columns.length + 2} className="px-6 py-24 text-center">
                      <div className="flex flex-col items-center justify-center max-w-sm mx-auto">
                        <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center mb-4">
                          <Search className="w-8 h-8 text-gray-300" />
                        </div>
                        <h3 className="text-gray-900 font-medium mb-1">No records found</h3>
                        <p className="text-gray-500 text-sm mb-6">
                          {searchTerm ? `No results matching "${searchTerm}"` : "This table has no data yet. Run extraction to get started."}
                        </p>
                        <Button variant="outline" onClick={handleProcessNew} className="bg-white">
                          <Zap className="w-4 h-4 mr-2 text-amber-500" />
                          Process Documents
                        </Button>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Schema Editor Modal (now integrated) */}
      <SchemaEditorModal
        table={table}
        tableId={tableId}
        isOpen={showSchemaModal}
        onClose={() => setShowSchemaModal(false)}
        onSave={loadTable}
      />
    </div>
  );
}
