/**
 * AI Tables API client
 */
import { ApiError } from './client';

const API_BASE = '/api/v1';

async function handleResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: 'Unknown error' }));
    throw new ApiError(response.status, error.detail || 'Request failed');
  }
  return response.json();
}

// Types
export type ExtractionModel = 'auto' | 'claude-sonnet' | 'claude-haiku' | 'gpt-4o' | 'gpt-4o-mini';

export interface ColumnDefinition {
  id: string;
  name: string;
  data_type: 'text' | 'number' | 'date' | 'boolean' | 'list' | 'enum' | 'currency' | 'email' | 'url';
  extraction_prompt: string;
  required: boolean;
  description?: string;
  enum_options?: string[];
  order: number;
  extraction_model?: ExtractionModel; // Model to use for this column
}

export type DataSourceType = 'all' | 'folder' | 'knowledge_hub' | 'document_type';

export interface DataSourceConfig {
  type: DataSourceType;
  folder_id?: string;
  folder_name?: string;
  knowledge_hub_id?: string;
  knowledge_hub_name?: string;
  document_type?: string;
}

export interface TableTemplate {
  id: string;
  name: string;
  description: string;
  icon: string;
  category: string;
  columns: Omit<ColumnDefinition, 'id' | 'order'>[];
  suggested_data_source?: DataSourceType;
}

export interface AITable {
  id: string;
  name: string;
  description?: string;
  folder_scope?: string;
  data_source?: DataSourceConfig;
  status: 'draft' | 'active' | 'processing' | 'archived';
  extraction_model: string;
  confidence_threshold: number;
  columns: ColumnDefinition[];
  row_count: number;
  created_at: string;
  updated_at: string;
  last_processed_at?: string;
  template_id?: string;
}

export interface ExtractedValue {
  value: unknown;
  confidence: number;
  is_manually_edited: boolean;
  extracted_at?: string;
}

export interface TableRow {
  id: string;
  document_id?: string;
  document_name?: string;
  source?: string;
  external_id?: string;
  status: 'pending' | 'processing' | 'completed' | 'failed' | 'review_needed';
  extracted_values: Record<string, ExtractedValue>;
  error_message?: string;
  created_at: string;
  extracted_at?: string;
  reviewed_at?: string;
  reviewed_by?: string;
}

export interface CreateTableRequest {
  name: string;
  description?: string;
  folder_scope?: string;
  data_source?: DataSourceConfig;
  columns?: Omit<ColumnDefinition, 'id' | 'order'>[];
  confidence_threshold?: number;
  template_id?: string;
}

export interface UpdateTableRequest {
  name?: string;
  description?: string;
  folder_scope?: string;
  confidence_threshold?: number;
}

export interface AddColumnRequest {
  name: string;
  data_type?: string;
  extraction_prompt: string;
  required?: boolean;
  description?: string;
  enum_options?: string[];
  extraction_model?: ExtractionModel;
}

export interface UpdateColumnRequest {
  name?: string;
  data_type?: string;
  extraction_prompt?: string;
  required?: boolean;
  description?: string;
  enum_options?: string[];
}

export interface ProcessResult {
  processed: number;
  failed: number;
  skipped: number;
  total_rows: number;
}

// API Methods
export const aiTablesApi = {
  // Table CRUD
  list: async (options?: { status?: string; folder_scope?: string; limit?: number; offset?: number }) => {
    const params = new URLSearchParams();
    if (options?.status) params.set('status', options.status);
    if (options?.folder_scope) params.set('folder_scope', options.folder_scope);
    if (options?.limit) params.set('limit', options.limit.toString());
    if (options?.offset) params.set('offset', options.offset.toString());

    const response = await fetch(`${API_BASE}/ai-tables/?${params}`);
    return handleResponse<AITable[]>(response);
  },

  get: async (id: string) => {
    const response = await fetch(`${API_BASE}/ai-tables/${id}`);
    return handleResponse<AITable>(response);
  },

  create: async (data: CreateTableRequest) => {
    const response = await fetch(`${API_BASE}/ai-tables/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return handleResponse<AITable>(response);
  },

  update: async (id: string, data: UpdateTableRequest) => {
    const response = await fetch(`${API_BASE}/ai-tables/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return handleResponse<AITable>(response);
  },

  delete: async (id: string) => {
    const response = await fetch(`${API_BASE}/ai-tables/${id}`, {
      method: 'DELETE',
    });
    return handleResponse<{ status: string; id: string }>(response);
  },

  // Column operations
  addColumn: async (tableId: string, column: AddColumnRequest) => {
    const response = await fetch(`${API_BASE}/ai-tables/${tableId}/columns`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(column),
    });
    return handleResponse<AITable>(response);
  },

  updateColumn: async (tableId: string, columnId: string, updates: UpdateColumnRequest) => {
    const response = await fetch(`${API_BASE}/ai-tables/${tableId}/columns/${columnId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    });
    return handleResponse<AITable>(response);
  },

  deleteColumn: async (tableId: string, columnId: string) => {
    const response = await fetch(`${API_BASE}/ai-tables/${tableId}/columns/${columnId}`, {
      method: 'DELETE',
    });
    return handleResponse<AITable>(response);
  },

  // Row operations
  listRows: async (tableId: string, options?: { status?: string; limit?: number; offset?: number }) => {
    const params = new URLSearchParams();
    if (options?.status) params.set('status', options.status);
    if (options?.limit) params.set('limit', options.limit.toString());
    if (options?.offset) params.set('offset', options.offset.toString());

    const response = await fetch(`${API_BASE}/ai-tables/${tableId}/rows?${params}`);
    return handleResponse<TableRow[]>(response);
  },

  processDocuments: async (tableId: string, documentIds: string[]) => {
    const response = await fetch(`${API_BASE}/ai-tables/${tableId}/rows/process`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ document_ids: documentIds }),
    });
    return handleResponse<ProcessResult>(response);
  },

  updateRowValue: async (tableId: string, rowId: string, columnId: string, value: unknown) => {
    const response = await fetch(`${API_BASE}/ai-tables/${tableId}/rows/${rowId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ column_id: columnId, value }),
    });
    return handleResponse<TableRow>(response);
  },

  markRowReviewed: async (tableId: string, rowId: string, reviewer: string) => {
    const response = await fetch(`${API_BASE}/ai-tables/${tableId}/rows/${rowId}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reviewer }),
    });
    return handleResponse<TableRow>(response);
  },

  // Export
  exportCsv: async (tableId: string) => {
    const response = await fetch(`${API_BASE}/ai-tables/${tableId}/export?format=csv`);
    if (!response.ok) {
      throw new ApiError(response.status, 'Export failed');
    }
    return response.blob();
  },

  exportJson: async (tableId: string) => {
    const response = await fetch(`${API_BASE}/ai-tables/${tableId}/export?format=json`);
    if (!response.ok) {
      throw new ApiError(response.status, 'Export failed');
    }
    return response.json();
  },
};

// Pre-built extraction templates
export const TABLE_TEMPLATES: TableTemplate[] = [
  {
    id: 'invoice',
    name: 'Invoice Extraction',
    description: 'Extract vendor info, line items, totals, and payment details from invoices',
    icon: '🧾',
    category: 'Finance',
    columns: [
      { name: 'Invoice Number', data_type: 'text', extraction_prompt: 'Extract the invoice number or invoice ID from the document header', required: true },
      { name: 'Vendor Name', data_type: 'text', extraction_prompt: 'Extract the vendor/supplier company name', required: true },
      { name: 'Invoice Date', data_type: 'date', extraction_prompt: 'Extract the invoice date in YYYY-MM-DD format', required: true },
      { name: 'Due Date', data_type: 'date', extraction_prompt: 'Extract the payment due date in YYYY-MM-DD format', required: false },
      { name: 'Subtotal', data_type: 'currency', extraction_prompt: 'Extract the subtotal amount before tax', required: false },
      { name: 'Tax Amount', data_type: 'currency', extraction_prompt: 'Extract the total tax amount', required: false },
      { name: 'Total Amount', data_type: 'currency', extraction_prompt: 'Extract the total invoice amount including tax', required: true },
      { name: 'Currency', data_type: 'text', extraction_prompt: 'Extract the currency code (e.g., USD, EUR, GBP)', required: false },
      { name: 'Payment Terms', data_type: 'text', extraction_prompt: 'Extract payment terms (e.g., Net 30, Due on Receipt)', required: false },
    ],
    suggested_data_source: 'folder',
  },
  {
    id: 'receipt',
    name: 'Receipt Parser',
    description: 'Extract merchant, items, and payment info from receipts',
    icon: '🛒',
    category: 'Finance',
    columns: [
      { name: 'Merchant Name', data_type: 'text', extraction_prompt: 'Extract the store or merchant name', required: true },
      { name: 'Date', data_type: 'date', extraction_prompt: 'Extract the transaction date in YYYY-MM-DD format', required: true },
      { name: 'Total', data_type: 'currency', extraction_prompt: 'Extract the total amount paid', required: true },
      { name: 'Payment Method', data_type: 'enum', extraction_prompt: 'Identify the payment method used', required: false, enum_options: ['Cash', 'Credit Card', 'Debit Card', 'Mobile Payment', 'Other'] },
      { name: 'Items', data_type: 'list', extraction_prompt: 'List all purchased items with their prices', required: false },
      { name: 'Tax', data_type: 'currency', extraction_prompt: 'Extract the tax amount', required: false },
    ],
    suggested_data_source: 'folder',
  },
  {
    id: 'contract',
    name: 'Contract Analysis',
    description: 'Extract key terms, parties, dates, and clauses from contracts',
    icon: '📋',
    category: 'Legal',
    columns: [
      { name: 'Contract Title', data_type: 'text', extraction_prompt: 'Extract the title or name of the agreement', required: true },
      { name: 'Party A', data_type: 'text', extraction_prompt: 'Extract the first party name (usually the company offering the contract)', required: true },
      { name: 'Party B', data_type: 'text', extraction_prompt: 'Extract the second party name (usually the client or recipient)', required: true },
      { name: 'Effective Date', data_type: 'date', extraction_prompt: 'Extract when the contract becomes effective', required: true },
      { name: 'Expiration Date', data_type: 'date', extraction_prompt: 'Extract when the contract expires or ends', required: false },
      { name: 'Contract Value', data_type: 'currency', extraction_prompt: 'Extract the total contract value or amount', required: false },
      { name: 'Auto-Renewal', data_type: 'boolean', extraction_prompt: 'Does the contract auto-renew?', required: false },
      { name: 'Termination Notice', data_type: 'text', extraction_prompt: 'Extract the required notice period for termination', required: false },
      { name: 'Governing Law', data_type: 'text', extraction_prompt: 'Extract the jurisdiction or governing law', required: false },
    ],
    suggested_data_source: 'folder',
  },
  {
    id: 'resume',
    name: 'Resume/CV Parser',
    description: 'Extract candidate information, experience, and skills from resumes',
    icon: '👤',
    category: 'HR',
    columns: [
      { name: 'Full Name', data_type: 'text', extraction_prompt: 'Extract the candidate full name', required: true },
      { name: 'Email', data_type: 'email', extraction_prompt: 'Extract the email address', required: true },
      { name: 'Phone', data_type: 'text', extraction_prompt: 'Extract the phone number', required: false },
      { name: 'Location', data_type: 'text', extraction_prompt: 'Extract the city and country of residence', required: false },
      { name: 'Current Title', data_type: 'text', extraction_prompt: 'Extract current or most recent job title', required: false },
      { name: 'Years of Experience', data_type: 'number', extraction_prompt: 'Calculate total years of professional experience', required: false },
      { name: 'Skills', data_type: 'list', extraction_prompt: 'List all technical and professional skills mentioned', required: false },
      { name: 'Education', data_type: 'text', extraction_prompt: 'Extract highest degree and institution', required: false },
      { name: 'LinkedIn', data_type: 'url', extraction_prompt: 'Extract LinkedIn profile URL if present', required: false },
    ],
    suggested_data_source: 'folder',
  },
  {
    id: 'financial-statement',
    name: 'Financial Statement',
    description: 'Extract key metrics from financial reports and statements',
    icon: '📊',
    category: 'Finance',
    columns: [
      { name: 'Company Name', data_type: 'text', extraction_prompt: 'Extract the company name', required: true },
      { name: 'Report Period', data_type: 'text', extraction_prompt: 'Extract the reporting period (e.g., Q3 2024, FY 2023)', required: true },
      { name: 'Revenue', data_type: 'currency', extraction_prompt: 'Extract total revenue/sales', required: true },
      { name: 'Net Income', data_type: 'currency', extraction_prompt: 'Extract net income/profit', required: false },
      { name: 'Total Assets', data_type: 'currency', extraction_prompt: 'Extract total assets', required: false },
      { name: 'Total Liabilities', data_type: 'currency', extraction_prompt: 'Extract total liabilities', required: false },
      { name: 'Cash Flow', data_type: 'currency', extraction_prompt: 'Extract operating cash flow', required: false },
      { name: 'EPS', data_type: 'number', extraction_prompt: 'Extract earnings per share', required: false },
    ],
    suggested_data_source: 'folder',
  },
  {
    id: 'meeting-notes',
    name: 'Meeting Notes',
    description: 'Extract attendees, decisions, and action items from meeting notes',
    icon: '📝',
    category: 'General',
    columns: [
      { name: 'Meeting Title', data_type: 'text', extraction_prompt: 'Extract the meeting title or subject', required: true },
      { name: 'Date', data_type: 'date', extraction_prompt: 'Extract the meeting date', required: true },
      { name: 'Attendees', data_type: 'list', extraction_prompt: 'List all meeting attendees/participants', required: false },
      { name: 'Key Decisions', data_type: 'list', extraction_prompt: 'List all key decisions made during the meeting', required: false },
      { name: 'Action Items', data_type: 'list', extraction_prompt: 'List all action items with assignees if mentioned', required: false },
      { name: 'Next Meeting', data_type: 'date', extraction_prompt: 'Extract the next meeting date if scheduled', required: false },
    ],
    suggested_data_source: 'all',
  },
  {
    id: 'purchase-order',
    name: 'Purchase Order',
    description: 'Extract PO details, items, and delivery information',
    icon: '📦',
    category: 'Finance',
    columns: [
      { name: 'PO Number', data_type: 'text', extraction_prompt: 'Extract the purchase order number', required: true },
      { name: 'Vendor', data_type: 'text', extraction_prompt: 'Extract the vendor/supplier name', required: true },
      { name: 'Order Date', data_type: 'date', extraction_prompt: 'Extract the order date', required: true },
      { name: 'Delivery Date', data_type: 'date', extraction_prompt: 'Extract the expected delivery date', required: false },
      { name: 'Ship To', data_type: 'text', extraction_prompt: 'Extract the shipping address', required: false },
      { name: 'Line Items', data_type: 'list', extraction_prompt: 'List all items with quantities and unit prices', required: false },
      { name: 'Total Amount', data_type: 'currency', extraction_prompt: 'Extract the total PO amount', required: true },
      { name: 'Payment Terms', data_type: 'text', extraction_prompt: 'Extract payment terms', required: false },
    ],
    suggested_data_source: 'folder',
  },
  {
    id: 'medical-record',
    name: 'Medical Record',
    description: 'Extract patient info, diagnoses, and treatments from medical documents',
    icon: '🏥',
    category: 'Healthcare',
    columns: [
      { name: 'Patient Name', data_type: 'text', extraction_prompt: 'Extract the patient full name', required: true },
      { name: 'Date of Birth', data_type: 'date', extraction_prompt: 'Extract the patient date of birth', required: false },
      { name: 'Visit Date', data_type: 'date', extraction_prompt: 'Extract the date of visit or service', required: true },
      { name: 'Provider', data_type: 'text', extraction_prompt: 'Extract the healthcare provider or physician name', required: false },
      { name: 'Diagnosis', data_type: 'list', extraction_prompt: 'List all diagnoses mentioned', required: false },
      { name: 'Medications', data_type: 'list', extraction_prompt: 'List all prescribed medications with dosages', required: false },
      { name: 'Procedures', data_type: 'list', extraction_prompt: 'List any procedures performed', required: false },
      { name: 'Follow-up', data_type: 'text', extraction_prompt: 'Extract follow-up instructions or next appointment', required: false },
    ],
    suggested_data_source: 'folder',
  },
];

// Available extraction models
export const EXTRACTION_MODELS: { value: ExtractionModel; label: string; description: string }[] = [
  { value: 'auto', label: 'Auto (Recommended)', description: 'Automatically selects the best model' },
  { value: 'claude-sonnet', label: 'Claude Sonnet', description: 'Best accuracy for complex extraction' },
  { value: 'claude-haiku', label: 'Claude Haiku', description: 'Faster, good for simple fields' },
  { value: 'gpt-4o', label: 'GPT-4o', description: 'OpenAI\'s most capable model' },
  { value: 'gpt-4o-mini', label: 'GPT-4o Mini', description: 'Faster and more cost-effective' },
];
