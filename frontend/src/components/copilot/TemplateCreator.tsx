'use client';

import { useState } from 'react';
import { Icon } from '@iconify/react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

interface Template {
  id: string;
  name: string;
  description: string;
  icon: string;
  fields: Array<{ name: string; label: string; placeholder: string }>;
  template: string;
}

const templates: Template[] = [
  {
    id: 'market-research',
    name: 'Market Research Report',
    description: 'Comprehensive market analysis with trends and competitors',
    icon: 'ph:chart-line-up',
    fields: [
      { name: 'industry', label: 'Industry', placeholder: 'e.g., Healthcare Technology' },
      { name: 'region', label: 'Region', placeholder: 'e.g., North America' },
      { name: 'focus', label: 'Focus Areas', placeholder: 'e.g., AI diagnostics, telemedicine' },
    ],
    template: `Create a comprehensive market research report for the {{industry}} industry in {{region}}.

Focus on the following areas: {{focus}}

The report should include:
1. Executive Summary
2. Market Overview and Size
3. Key Trends and Drivers
4. Competitive Landscape
5. SWOT Analysis
6. Market Opportunities
7. Recommendations

Use data from the provided documents to support your analysis.`,
  },
  {
    id: 'executive-summary',
    name: 'Executive Summary',
    description: 'Concise summary for stakeholders',
    icon: 'ph:file-text',
    fields: [
      { name: 'topic', label: 'Topic', placeholder: 'e.g., Q4 Performance Review' },
      { name: 'audience', label: 'Audience', placeholder: 'e.g., Board of Directors' },
    ],
    template: `Create an executive summary about {{topic}} for {{audience}}.

The summary should:
- Be concise (1-2 pages)
- Highlight key findings and metrics
- Include actionable recommendations
- Use bullet points for clarity

Base your analysis on the documents in context.`,
  },
  {
    id: 'meeting-notes',
    name: 'Meeting Notes',
    description: 'Structured meeting summary',
    icon: 'ph:note',
    fields: [
      { name: 'meeting_type', label: 'Meeting Type', placeholder: 'e.g., Strategy Planning' },
      { name: 'participants', label: 'Participants', placeholder: 'e.g., Marketing Team' },
    ],
    template: `Create structured meeting notes for a {{meeting_type}} meeting with {{participants}}.

Include:
- Meeting Overview
- Key Discussion Points
- Decisions Made
- Action Items (with owners and deadlines)
- Next Steps

Summarize the content from the provided documents.`,
  },
  {
    id: 'proposal',
    name: 'Business Proposal',
    description: 'Professional proposal document',
    icon: 'ph:presentation-chart',
    fields: [
      { name: 'project', label: 'Project Name', placeholder: 'e.g., Digital Transformation' },
      { name: 'client', label: 'Client', placeholder: 'e.g., Acme Corp' },
      { name: 'objective', label: 'Objective', placeholder: 'e.g., Modernize legacy systems' },
    ],
    template: `Create a professional business proposal for {{project}} for {{client}}.

Objective: {{objective}}

The proposal should include:
1. Executive Summary
2. Problem Statement
3. Proposed Solution
4. Methodology and Timeline
5. Deliverables
6. Team and Resources
7. Investment and ROI
8. Next Steps

Reference the context documents for supporting information.`,
  },
  {
    id: 'comparison',
    name: 'Comparison Analysis',
    description: 'Compare products, services, or options',
    icon: 'ph:scales',
    fields: [
      { name: 'subject', label: 'What to Compare', placeholder: 'e.g., Cloud Providers' },
      { name: 'criteria', label: 'Criteria', placeholder: 'e.g., pricing, features, support' },
    ],
    template: `Create a detailed comparison analysis of {{subject}}.

Evaluation criteria: {{criteria}}

The analysis should:
- Create a comparison matrix
- Highlight pros and cons of each option
- Provide scoring for each criterion
- Give a final recommendation

Use the documents in context for your analysis.`,
  },
  {
    id: 'custom',
    name: 'Custom Template',
    description: 'Create your own template',
    icon: 'ph:magic-wand',
    fields: [
      { name: 'prompt', label: 'Your Request', placeholder: 'Describe what you want to create...' },
    ],
    template: `{{prompt}}

Please use the documents I have provided for context and reference.`,
  },
];

interface TemplateCreatorProps {
  onClose: () => void;
  onGenerate: (prompt: string) => void;
}

export function TemplateCreator({ onClose, onGenerate }: TemplateCreatorProps) {
  const [selectedTemplate, setSelectedTemplate] = useState<Template | null>(null);
  const [fieldValues, setFieldValues] = useState<Record<string, string>>({});

  const handleFieldChange = (name: string, value: string) => {
    setFieldValues(prev => ({ ...prev, [name]: value }));
  };

  const handleGenerate = () => {
    if (!selectedTemplate) return;

    let prompt = selectedTemplate.template;
    for (const [key, value] of Object.entries(fieldValues)) {
      prompt = prompt.replace(new RegExp(`\\{\\{${key}\\}\\}`, 'g'), value || `[${key}]`);
    }

    onGenerate(prompt);
    onClose();
  };

  const allFieldsFilled = selectedTemplate?.fields.every(
    field => fieldValues[field.name]?.trim()
  );

  return (
    <div className="absolute inset-0 bg-background/95 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-card border border-border rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <div>
            <h2 className="text-lg font-semibold text-foreground">
              {selectedTemplate ? selectedTemplate.name : 'Create from Template'}
            </h2>
            <p className="text-sm text-muted-foreground">
              {selectedTemplate
                ? 'Fill in the details to generate your document'
                : 'Choose a template to get started'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {selectedTemplate && (
              <button
                onClick={() => {
                  setSelectedTemplate(null);
                  setFieldValues({});
                }}
                className="p-2 hover:bg-muted rounded-lg transition-colors"
              >
                <Icon icon="ph:arrow-left" className="w-5 h-5 text-muted-foreground" />
              </button>
            )}
            <button
              onClick={onClose}
              className="p-2 hover:bg-muted rounded-lg transition-colors"
            >
              <Icon icon="ph:x" className="w-5 h-5 text-muted-foreground" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="max-h-[500px] overflow-y-auto p-6">
          {!selectedTemplate ? (
            /* Template Selection */
            <div className="grid grid-cols-2 gap-3">
              {templates.map((template) => (
                <button
                  key={template.id}
                  onClick={() => setSelectedTemplate(template)}
                  className="flex items-start gap-3 p-4 rounded-xl border border-border hover:border-primary/30 hover:bg-muted/30 transition-all text-left group"
                >
                  <div className="p-2 rounded-lg bg-primary/10 text-primary group-hover:bg-primary group-hover:text-white transition-colors">
                    <Icon icon={template.icon} className="w-5 h-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-foreground">
                      {template.name}
                    </p>
                    <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5">
                      {template.description}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            /* Template Form */
            <div className="space-y-4">
              {selectedTemplate.fields.map((field) => (
                <div key={field.name}>
                  <label className="block text-sm font-medium text-foreground mb-1.5">
                    {field.label}
                  </label>
                  {field.name === 'prompt' ? (
                    <textarea
                      value={fieldValues[field.name] || ''}
                      onChange={(e) => handleFieldChange(field.name, e.target.value)}
                      placeholder={field.placeholder}
                      rows={4}
                      className="w-full px-3 py-2 bg-muted/50 border border-border rounded-lg text-sm resize-none focus:ring-2 focus:ring-primary/20 focus:border-primary/50 outline-none transition-all"
                    />
                  ) : (
                    <Input
                      value={fieldValues[field.name] || ''}
                      onChange={(e) => handleFieldChange(field.name, e.target.value)}
                      placeholder={field.placeholder}
                    />
                  )}
                </div>
              ))}

              {/* Preview */}
              <div className="mt-6">
                <p className="text-xs font-medium text-muted-foreground mb-2">Preview</p>
                <div className="p-3 bg-muted/30 rounded-lg border border-border">
                  <p className="text-xs text-foreground/80 whitespace-pre-wrap line-clamp-6">
                    {(() => {
                      let preview = selectedTemplate.template;
                      for (const [key, value] of Object.entries(fieldValues)) {
                        preview = preview.replace(
                          new RegExp(`\\{\\{${key}\\}\\}`, 'g'),
                          value || `[${key}]`
                        );
                      }
                      return preview;
                    })()}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        {selectedTemplate && (
          <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-border bg-muted/30">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={handleGenerate} disabled={!allFieldsFilled}>
              <Icon icon="ph:sparkle" className="w-4 h-4 mr-2" />
              Generate
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

export default TemplateCreator;
