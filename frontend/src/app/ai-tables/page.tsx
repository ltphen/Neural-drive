'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AITableList } from '@/components/ai-tables/AITableList';
import { DataSourceSelector } from '@/components/ai-tables/DataSourceSelector';
import { TemplateSelector, TemplatePreview } from '@/components/ai-tables/TemplateSelector';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { aiTablesApi, type DataSourceConfig, type TableTemplate } from '@/lib/api/aiTables';
import { ChevronLeft, ChevronRight, Check } from 'lucide-react';
import { cn } from '@/lib/utils';

type WizardStep = 'template' | 'datasource' | 'details';

export default function AITablesPage() {
  const router = useRouter();
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creating, setCreating] = useState(false);
  const [currentStep, setCurrentStep] = useState<WizardStep>('template');

  const [selectedTemplate, setSelectedTemplate] = useState<TableTemplate | null>(null);
  const [dataSource, setDataSource] = useState<DataSourceConfig>({ type: 'all' });
  const [formData, setFormData] = useState({
    name: '',
    description: '',
  });

  function resetModal() {
    setCurrentStep('template');
    setSelectedTemplate(null);
    setDataSource({ type: 'all' });
    setFormData({ name: '', description: '' });
  }

  function handleOpenModal() {
    resetModal();
    setShowCreateModal(true);
  }

  function handleCloseModal() {
    setShowCreateModal(false);
    resetModal();
  }

  function handleTemplateSelect(template: TableTemplate | null) {
    setSelectedTemplate(template);
    if (template) {
      setFormData({
        name: template.name,
        description: template.description,
      });
      if (template.suggested_data_source) {
        setDataSource({ type: template.suggested_data_source });
      }
    } else {
      setFormData({ name: '', description: '' });
    }
  }

  function goToNextStep() {
    if (currentStep === 'template') {
      setCurrentStep('datasource');
    } else if (currentStep === 'datasource') {
      setCurrentStep('details');
    }
  }

  function goToPreviousStep() {
    if (currentStep === 'details') {
      setCurrentStep('datasource');
    } else if (currentStep === 'datasource') {
      setCurrentStep('template');
    }
  }

  async function handleCreate() {
    if (!formData.name.trim()) return;

    try {
      setCreating(true);

      // Build columns from template if selected
      const columns = selectedTemplate?.columns.map((col) => ({
        name: col.name,
        data_type: col.data_type,
        extraction_prompt: col.extraction_prompt,
        required: col.required,
        description: col.description,
        enum_options: col.enum_options,
        extraction_model: col.extraction_model,
      }));

      const table = await aiTablesApi.create({
        name: formData.name.trim(),
        description: formData.description.trim() || undefined,
        data_source: dataSource,
        folder_scope: dataSource.folder_id,
        columns: columns,
        template_id: selectedTemplate?.id,
      });

      handleCloseModal();
      router.push(`/ai-tables/${table.id}`);
    } catch (err) {
      console.error('Failed to create table:', err);
    } finally {
      setCreating(false);
    }
  }

  const stepTitle = {
    template: 'Choose a Template',
    datasource: 'Select Data Source',
    details: 'Table Details',
  };

  const stepNumber = {
    template: 1,
    datasource: 2,
    details: 3,
  };

  return (
    <div className="flex-1 p-8 bg-gray-50/50">
      <AITableList onCreateNew={handleOpenModal} />

      <Modal
        isOpen={showCreateModal}
        onClose={handleCloseModal}
        title="Create New AI Table"
        size="2xl"
        className="h-[85vh] flex flex-col"
      >
        <div className="flex-1 flex flex-col min-h-0 bg-white">
          {/* Progress Steps */}
          <div className="flex items-center justify-center gap-1 mb-6 px-8 py-6 border-b border-gray-100 bg-gray-50/30 shrink-0">
            {(['template', 'datasource', 'details'] as WizardStep[]).map((step, idx) => (
              <div key={step} className="flex items-center">
                <div className="flex flex-col items-center relative z-10">
                  <div
                    className={cn(
                      "flex items-center justify-center w-10 h-10 rounded-xl text-sm font-bold transition-all shadow-sm",
                      currentStep === step
                        ? "bg-gradient-to-br from-green-500 to-green-600 text-white ring-4 ring-green-100 scale-110"
                        : stepNumber[currentStep] > stepNumber[step]
                          ? "bg-green-100 text-green-700"
                          : "bg-white border-2 border-gray-200 text-gray-400"
                    )}
                  >
                    {stepNumber[currentStep] > stepNumber[step] ? (
                      <Check className="w-5 h-5" />
                    ) : (
                      idx + 1
                    )}
                  </div>
                  <span className={cn(
                    "absolute -bottom-7 text-xs font-semibold whitespace-nowrap transition-colors",
                    currentStep === step ? "text-green-700" : "text-gray-400"
                  )}>
                    {stepTitle[step]}
                  </span>
                </div>

                {idx < 2 && (
                  <div className="relative w-24 sm:w-32 h-[2px] mx-2 -mt-4 bg-gray-100">
                    <div
                      className={cn("absolute top-0 left-0 h-full bg-green-500 transition-all duration-300",
                        stepNumber[currentStep] > stepNumber[step] ? "w-full" : "w-0"
                      )}
                    />
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Step Content */}
          <div className="flex-1 overflow-y-auto px-8 py-6 mt-2 custom-scrollbar">
            {currentStep === 'template' && (
              <div className="space-y-4">
                <div className="text-center mb-8">
                  <h3 className="text-xl font-bold text-gray-900">Choose a Template</h3>
                  <p className="text-gray-500 mt-1">Start with a pre-built schema or create one from scratch.</p>
                </div>
                <TemplateSelector
                  selectedTemplate={selectedTemplate}
                  onSelect={handleTemplateSelect}
                  disabled={creating}
                />
              </div>
            )}

            {currentStep === 'datasource' && (
              <div className="space-y-6 max-w-3xl mx-auto py-4">
                <div className="flex flex-col gap-1 mb-6 text-center">
                  <h3 className="text-xl font-bold text-gray-900">Where is your data?</h3>
                  <p className="text-gray-500">Select the documents you want to process with this table.</p>
                </div>
                <DataSourceSelector
                  value={dataSource}
                  onChange={setDataSource}
                  disabled={creating}
                />
              </div>
            )}

            {currentStep === 'details' && (
              <div className="space-y-8 max-w-2xl mx-auto py-4">
                <div className="text-center mb-6">
                  <h3 className="text-xl font-bold text-gray-900">Final Details</h3>
                  <p className="text-gray-500 mt-1">Name your table and review settings.</p>
                </div>

                {selectedTemplate && (
                  <div className="bg-blue-50/50 p-4 rounded-xl border border-blue-100">
                    <h4 className="text-xs font-bold text-blue-700 uppercase tracking-wider mb-3">Selected Template</h4>
                    <TemplatePreview template={selectedTemplate} />
                  </div>
                )}

                <div className="grid gap-6">
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-2">
                      Table Name <span className="text-red-500">*</span>
                    </label>
                    <Input
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      placeholder="e.g., Q3 Invoice Extraction"
                      autoFocus
                      className="bg-white h-11 border-gray-200 focus:ring-green-500 focus:border-green-500 text-lg"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-2">
                      Description (optional)
                    </label>
                    <textarea
                      value={formData.description}
                      onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                      placeholder="Describe what data this table will extract..."
                      className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm min-h-[100px] focus:ring-2 focus:ring-green-500 focus:border-transparent outline-none transition-all resize-none bg-gray-50/30 focus:bg-white"
                    />
                  </div>
                </div>

                {/* Summary */}
                <div className="mt-6 p-5 bg-gray-50/80 rounded-xl border border-gray-100">
                  <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-4">Configuration Summary</h4>
                  <div className="space-y-3 text-sm">
                    <div className="flex justify-between items-center py-2 border-b border-gray-200 border-dashed">
                      <span className="text-gray-500">Template</span>
                      <span className="text-gray-900 font-semibold">{selectedTemplate?.name || 'Custom Schema'}</span>
                    </div>
                    <div className="flex justify-between items-center py-2 border-b border-gray-200 border-dashed">
                      <span className="text-gray-500">Data Source</span>
                      <span className="text-gray-900 font-semibold">
                        {dataSource.type === 'all' && 'All Documents'}
                        {dataSource.type === 'folder' && (dataSource.folder_name || 'Selected Folder')}
                        {dataSource.type === 'knowledge_hub' && (dataSource.knowledge_hub_name || 'Selected Hub')}
                        {dataSource.type === 'document_type' && dataSource.document_type}
                      </span>
                    </div>
                    <div className="flex justify-between items-center py-2">
                      <span className="text-gray-500">Columns</span>
                      <span className="text-gray-900 font-semibold">{selectedTemplate?.columns.length || 0} columns defined</span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Navigation Buttons */}
          <div className="flex justify-between p-6 border-t border-gray-100 bg-white shrink-0">
            <div>
              {currentStep !== 'template' && (
                <Button variant="outline" onClick={goToPreviousStep} disabled={creating} className="pl-3 pr-4 border-gray-200 text-gray-600 hover:text-gray-900">
                  <ChevronLeft className="w-4 h-4 mr-1" />
                  Back
                </Button>
              )}
            </div>

            <div className="flex gap-3">
              <Button variant="ghost" onClick={handleCloseModal} className="text-gray-500 hover:text-gray-900">
                Cancel
              </Button>

              {currentStep !== 'details' ? (
                <Button onClick={goToNextStep} className="bg-green-600 hover:bg-green-700 text-white shadow-lg shadow-green-200 px-6">
                  Next
                  <ChevronRight className="w-4 h-4 ml-1" />
                </Button>
              ) : (
                <Button onClick={handleCreate} disabled={creating || !formData.name.trim()} className="bg-green-600 hover:bg-green-700 text-white shadow-lg shadow-green-200 px-6">
                  {creating ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin mr-2" />
                      Creating...
                    </>
                  ) : 'Create Table'}
                </Button>
              )}
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
