import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  UploadCloud,
  FileText,
  Image as ImageIcon,
  Check,
  AlertCircle,
  HelpCircle,
  X,
  Plus,
  Minus,
  Sparkles,
} from 'lucide-react';
import type { MasterService, ServiceField, ServiceOption } from '../types/database';

export interface DynamicFormValues {
  [key: string]: any;
  instructions?: string;
}

export interface DynamicServiceFormProps {
  service: MasterService;
  initialValues?: Partial<DynamicFormValues>;
  initialFiles?: File[];
  onChange?: (values: DynamicFormValues, isValid: boolean, files: File[]) => void;
  onSubmit?: (values: DynamicFormValues, files: File[]) => void;
  disabled?: boolean;
  submitButtonText?: string;
  hideSubmitButton?: boolean;
}

export const DynamicServiceForm: React.FC<DynamicServiceFormProps> = ({
  service,
  initialValues = {},
  initialFiles = [],
  onChange,
  onSubmit,
  disabled = false,
  submitButtonText = 'Proceed to Shop Selection',
  hideSubmitButton = false,
}) => {
  // Initialize values from fields and default values
  const defaultFormState = useMemo(() => {
    const state: DynamicFormValues = { ...initialValues };
    const fields = service.fields || [];

    for (const field of fields) {
      if (state[field.field_key] === undefined) {
        if (field.default_value !== undefined && field.default_value !== null) {
          state[field.field_key] = field.default_value;
        } else if (field.options && field.options.length > 0) {
          const defaultOpt = field.options.find((o) => o.is_default) || field.options[0];
          state[field.field_key] = defaultOpt.value;
        } else {
          switch (field.field_type) {
            case 'number':
            case 'quantity':
              state[field.field_key] = field.validation_rules?.min ?? 1;
              break;
            case 'checkbox':
            case 'toggle':
              state[field.field_key] = false;
              break;
            case 'multi_select':
              state[field.field_key] = [];
              break;
            case 'dimensions':
              state[field.field_key] = {
                width: 3,
                height: 2,
                unit: 'feet',
              };
              break;
            default:
              state[field.field_key] = '';
          }
        }
      }
    }

    if (state.quantity === undefined) {
      state.quantity = 1;
    }

    return state;
  }, [service, initialValues]);

  const [formValues, setFormValues] = useState<DynamicFormValues>(defaultFormState);
  const [uploadedFiles, setUploadedFiles] = useState<File[]>(initialFiles);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});

  // Sorted fields
  const fields = useMemo(() => {
    return [...(service.fields || [])].sort(
      (a, b) => (a.display_order ?? 0) - (b.display_order ?? 0)
    );
  }, [service.fields]);

  // Evaluate conditional visibility for a field
  const isFieldVisible = useCallback(
    (field: ServiceField): boolean => {
      const cond = field.conditional_rules;
      if (!cond || !cond.depends_on_field) return true;

      const parentVal = formValues[cond.depends_on_field];

      if (cond.show_when_equals !== undefined) {
        if (Array.isArray(cond.show_when_equals)) {
          return cond.show_when_equals.includes(parentVal);
        }
        return parentVal === cond.show_when_equals;
      }

      if (cond.hide_when_equals !== undefined) {
        if (Array.isArray(cond.hide_when_equals)) {
          return !cond.hide_when_equals.includes(parentVal);
        }
        return parentVal !== cond.hide_when_equals;
      }

      return true;
    },
    [formValues]
  );

  // Validate form fields
  const validateForm = useCallback(
    (values: DynamicFormValues, files: File[]): Record<string, string> => {
      const errs: Record<string, string> = {};

      for (const field of fields) {
        if (!isFieldVisible(field)) continue;

        const val = values[field.field_key];
        const rules = field.validation_rules || {};

        if (field.is_required) {
          if (field.field_type === 'file') {
            if (files.length === 0) {
              errs[field.field_key] = rules.custom_error || `${field.label} is required`;
            }
          } else if (
            val === undefined ||
            val === null ||
            val === '' ||
            (Array.isArray(val) && val.length === 0)
          ) {
            errs[field.field_key] = rules.custom_error || `${field.label} is required`;
            continue;
          }
        }

        if (field.field_type === 'number' || field.field_type === 'quantity') {
          const num = Number(val);
          if (isNaN(num)) {
            errs[field.field_key] = 'Must be a valid number';
          } else {
            if (rules.min !== undefined && num < rules.min) {
              errs[field.field_key] = `Minimum allowed is ${rules.min}`;
            }
            if (rules.max !== undefined && num > rules.max) {
              errs[field.field_key] = `Maximum allowed is ${rules.max}`;
            }
          }
        }

        if (field.field_type === 'text' && val) {
          const str = String(val);
          if (rules.min_length !== undefined && str.length < rules.min_length) {
            errs[field.field_key] = `Must be at least ${rules.min_length} characters`;
          }
          if (rules.max_length !== undefined && str.length > rules.max_length) {
            errs[field.field_key] = `Must not exceed ${rules.max_length} characters`;
          }
          if (rules.pattern) {
            try {
              const regex = new RegExp(rules.pattern);
              if (!regex.test(str)) {
                errs[field.field_key] = rules.custom_error || 'Invalid format';
              }
            } catch {
              // ignore invalid regex
            }
          }
        }

        if (field.field_type === 'dimensions' && val) {
          const w = Number(val.width);
          const h = Number(val.height);
          if (isNaN(w) || w <= 0 || isNaN(h) || h <= 0) {
            errs[field.field_key] = 'Enter valid positive width and height';
          }
        }
      }

      return errs;
    },
    [fields, isFieldVisible]
  );

  // Synchronize changes upward
  useEffect(() => {
    const currentErrors = validateForm(formValues, uploadedFiles);
    setErrors(currentErrors);
    const isValid = Object.keys(currentErrors).length === 0;
    if (onChange) {
      onChange(formValues, isValid, uploadedFiles);
    }
  }, [formValues, uploadedFiles, validateForm, onChange]);

  const handleFieldValueChange = (key: string, val: any) => {
    setFormValues((prev) => ({ ...prev, [key]: val }));
    setTouched((prev) => ({ ...prev, [key]: true }));
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;
    const newFiles = Array.from(e.target.files);
    const updated = [...uploadedFiles, ...newFiles];
    setUploadedFiles(updated);
    e.target.value = '';
  };

  const removeFile = (index: number) => {
    setUploadedFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const currentErrors = validateForm(formValues, uploadedFiles);
    setErrors(currentErrors);

    // Touch all visible fields
    const allTouched: Record<string, boolean> = {};
    for (const f of fields) allTouched[f.field_key] = true;
    setTouched(allTouched);

    if (Object.keys(currentErrors).length === 0 && onSubmit) {
      onSubmit(formValues, uploadedFiles);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Service Header Info */}
      <div className="p-4 rounded-2xl bg-neutral-900 border border-white/10 flex items-start gap-3.5">
        <div className="w-10 h-10 rounded-xl bg-[#D93200]/15 text-[#FF3B00] flex items-center justify-center shrink-0 border border-[#FF3B00]/30 font-mono font-bold text-sm">
          <Sparkles className="w-5 h-5 text-[#FF3B00]" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="font-serif font-bold text-white text-base tracking-tight truncate">
              {service.name}
            </h3>
            <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-white/10 text-white/70">
              {service.pricing_model?.replace('_', ' ')}
            </span>
          </div>
          {service.description && (
            <p className="text-xs text-neutral-400 mt-1 line-clamp-2 leading-relaxed">
              {service.description}
            </p>
          )}
        </div>
      </div>

      {/* Render Dynamic Fields */}
      <div className="space-y-4">
        {fields.map((field) => {
          if (!isFieldVisible(field)) return null;

          const error = touched[field.field_key] ? errors[field.field_key] : undefined;
          const val = formValues[field.field_key];

          return (
            <div
              key={field.id || field.field_key}
              className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 hover:border-white/20 transition-all space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-neutral-200 flex items-center gap-1.5">
                  {field.label}
                  {field.is_required && (
                    <span className="text-[#FF3B00] text-sm leading-none">*</span>
                  )}
                </label>

                {field.help_text && (
                  <div className="group relative flex items-center">
                    <HelpCircle className="w-3.5 h-3.5 text-neutral-400 cursor-help" />
                    <div className="hidden group-hover:block absolute right-0 top-5 z-20 w-48 p-2 text-[11px] leading-tight text-white bg-neutral-900 border border-white/20 rounded-lg shadow-xl pointer-events-none">
                      {field.help_text}
                    </div>
                  </div>
                )}
              </div>

              {/* RENDER FIELD CONTROL BY TYPE */}
              {renderControl({
                field,
                value: val,
                onChange: (newVal) => handleFieldValueChange(field.field_key, newVal),
                disabled,
                error: !!error,
                uploadedFiles,
                handleFileUpload,
                removeFile,
              })}

              {error && (
                <div className="flex items-center gap-1 text-[11px] text-rose-400 font-sans mt-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{error}</span>
                </div>
              )}
            </div>
          );
        })}

        {/* Generic Customer Instructions Field */}
        <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-2">
          <label className="text-xs font-semibold text-neutral-200">
            Special Instructions / Notes for the Shop
          </label>
          <textarea
            value={formValues.instructions || ''}
            onChange={(e) => handleFieldValueChange('instructions', e.target.value)}
            disabled={disabled}
            rows={2}
            placeholder="e.g. Leave extra margin for punch holes, laminate matte, call before printing..."
            className="w-full text-xs bg-black/40 border border-white/10 rounded-xl px-3.5 py-2.5 text-white placeholder-neutral-500 focus:outline-none focus:border-[#FF3B00]/60 resize-none transition-colors"
          />
        </div>
      </div>

      {!hideSubmitButton && (
        <button
          type="submit"
          disabled={disabled || Object.keys(errors).length > 0}
          className="w-full py-3.5 px-4 rounded-2xl bg-[#FF3B00] hover:bg-[#D93200] disabled:bg-neutral-800 disabled:text-neutral-500 text-white font-sans font-semibold text-sm transition-all shadow-lg shadow-[#FF3B00]/20 flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
        >
          <span>{submitButtonText}</span>
        </button>
      )}
    </form>
  );
};

// ==============================================================================
// FIELD CONTROLS HELPER
// ==============================================================================
interface RenderControlProps {
  field: ServiceField;
  value: any;
  onChange: (val: any) => void;
  disabled: boolean;
  error: boolean;
  uploadedFiles: File[];
  handleFileUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  removeFile: (idx: number) => void;
}

function renderControl({
  field,
  value,
  onChange,
  disabled,
  error,
  uploadedFiles,
  handleFileUpload,
  removeFile,
}: RenderControlProps) {
  const options = field.options || [];

  switch (field.field_type) {
    // 1. SELECT DROPDOWN
    case 'select':
      return (
        <select
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          className={`w-full text-xs bg-black/40 border rounded-xl px-3 py-2.5 text-white focus:outline-none focus:border-[#FF3B00]/60 transition-colors ${
            error ? 'border-rose-500/60' : 'border-white/15'
          }`}
        >
          <option value="" disabled className="bg-neutral-900 text-neutral-500">
            {field.placeholder || `Select ${field.label}...`}
          </option>
          {options.map((opt: ServiceOption) => (
            <option key={opt.id || opt.value} value={opt.value} className="bg-neutral-900 text-white">
              {opt.label}
              {Number(opt.default_price_impact) > 0
                ? ` (+₹${Number(opt.default_price_impact).toFixed(2)})`
                : ''}
            </option>
          ))}
        </select>
      );

    // 2. RADIO GROUP
    case 'radio':
      return (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {options.map((opt: ServiceOption) => {
            const isChecked = value === opt.value;
            const priceExtra = Number(opt.default_price_impact || 0);

            return (
              <button
                key={opt.id || opt.value}
                type="button"
                disabled={disabled}
                onClick={() => onChange(opt.value)}
                className={`py-2.5 px-3 rounded-xl border text-left flex flex-col justify-between gap-1 transition-all ${
                  isChecked
                    ? 'bg-[#FF3B00]/15 border-[#FF3B00] text-white shadow-sm'
                    : 'bg-black/20 border-white/10 text-neutral-300 hover:border-white/30'
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <span className="text-xs font-medium truncate">{opt.label}</span>
                  {isChecked && <Check className="w-3.5 h-3.5 text-[#FF3B00] shrink-0" />}
                </div>
                {priceExtra > 0 && (
                  <span className="text-[10px] font-mono text-emerald-400">
                    +₹{priceExtra.toFixed(2)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      );

    // 3. MULTI-SELECT
    case 'multi_select': {
      const selectedArr: string[] = Array.isArray(value) ? value : [];
      const toggleOption = (val: string) => {
        if (selectedArr.includes(val)) {
          onChange(selectedArr.filter((v) => v !== val));
        } else {
          onChange([...selectedArr, val]);
        }
      };

      return (
        <div className="grid grid-cols-2 gap-2">
          {options.map((opt: ServiceOption) => {
            const isChecked = selectedArr.includes(opt.value);
            const priceExtra = Number(opt.default_price_impact || 0);

            return (
              <button
                key={opt.id || opt.value}
                type="button"
                disabled={disabled}
                onClick={() => toggleOption(opt.value)}
                className={`py-2.5 px-3 rounded-xl border text-left flex items-center justify-between gap-2 transition-all ${
                  isChecked
                    ? 'bg-[#FF3B00]/15 border-[#FF3B00] text-white shadow-sm'
                    : 'bg-black/20 border-white/10 text-neutral-300 hover:border-white/30'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-medium truncate">{opt.label}</div>
                  {priceExtra > 0 && (
                    <div className="text-[10px] font-mono text-emerald-400">
                      +₹{priceExtra.toFixed(2)}
                    </div>
                  )}
                </div>
                <div
                  className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                    isChecked
                      ? 'bg-[#FF3B00] border-[#FF3B00] text-white'
                      : 'border-white/30 bg-black/40'
                  }`}
                >
                  {isChecked && <Check className="w-3 h-3 text-white" />}
                </div>
              </button>
            );
          })}
        </div>
      );
    }

    // 4. QUANTITY STEPPER
    case 'quantity':
    case 'number': {
      const numVal = Number(value || 1);
      const min = field.validation_rules?.min ?? 1;
      const max = field.validation_rules?.max ?? 9999;
      const step = field.validation_rules?.step ?? 1;

      return (
        <div className="flex items-center gap-3">
          <div className="flex items-center rounded-xl bg-black/40 border border-white/15 p-1">
            <button
              type="button"
              disabled={disabled || numVal <= min}
              onClick={() => onChange(Math.max(min, numVal - step))}
              className="w-8 h-8 rounded-lg bg-white/5 hover:bg-white/15 text-white disabled:opacity-30 disabled:pointer-events-none flex items-center justify-center transition-colors"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <input
              type="number"
              value={numVal}
              min={min}
              max={max}
              step={step}
              disabled={disabled}
              onChange={(e) => {
                const val = parseInt(e.target.value, 10);
                onChange(isNaN(val) ? min : val);
              }}
              className="w-16 text-center text-sm font-mono font-bold bg-transparent text-white focus:outline-none"
            />
            <button
              type="button"
              disabled={disabled || numVal >= max}
              onClick={() => onChange(Math.min(max, numVal + step))}
              className="w-8 h-8 rounded-lg bg-white/5 hover:bg-white/15 text-white disabled:opacity-30 disabled:pointer-events-none flex items-center justify-center transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
          {field.placeholder && (
            <span className="text-xs text-neutral-400">{field.placeholder}</span>
          )}
        </div>
      );
    }

    // 5. DIMENSIONS (WIDTH x HEIGHT + UNIT)
    case 'dimensions': {
      const dim = typeof value === 'object' && value !== null ? value : { width: 3, height: 2, unit: 'feet' };

      return (
        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="text-[10px] text-neutral-400 font-mono uppercase block mb-1">
              Width
            </label>
            <input
              type="number"
              step="0.5"
              min="0.5"
              value={dim.width || ''}
              disabled={disabled}
              placeholder="Width"
              onChange={(e) =>
                onChange({ ...dim, width: parseFloat(e.target.value) || 0 })
              }
              className="w-full text-xs bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#FF3B00]/60"
            />
          </div>
          <div>
            <label className="text-[10px] text-neutral-400 font-mono uppercase block mb-1">
              Height
            </label>
            <input
              type="number"
              step="0.5"
              min="0.5"
              value={dim.height || ''}
              disabled={disabled}
              placeholder="Height"
              onChange={(e) =>
                onChange({ ...dim, height: parseFloat(e.target.value) || 0 })
              }
              className="w-full text-xs bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#FF3B00]/60"
            />
          </div>
          <div>
            <label className="text-[10px] text-neutral-400 font-mono uppercase block mb-1">
              Unit
            </label>
            <select
              value={dim.unit || 'feet'}
              disabled={disabled}
              onChange={(e) => onChange({ ...dim, unit: e.target.value })}
              className="w-full text-xs bg-black/40 border border-white/15 rounded-xl px-2.5 py-2 text-white focus:outline-none focus:border-[#FF3B00]/60"
            >
              <option value="feet" className="bg-neutral-900">Feet</option>
              <option value="inches" className="bg-neutral-900">Inches</option>
              <option value="cm" className="bg-neutral-900">Centimeters</option>
              <option value="meters" className="bg-neutral-900">Meters</option>
            </select>
          </div>
        </div>
      );
    }

    // 6. TOGGLE SWITCH
    case 'toggle':
    case 'checkbox': {
      const isChecked = Boolean(value);

      return (
        <button
          type="button"
          disabled={disabled}
          onClick={() => onChange(!isChecked)}
          className={`w-full py-2.5 px-3 rounded-xl border flex items-center justify-between transition-all ${
            isChecked
              ? 'bg-[#FF3B00]/15 border-[#FF3B00] text-white'
              : 'bg-black/20 border-white/10 text-neutral-300 hover:border-white/20'
          }`}
        >
          <span className="text-xs font-medium">
            {field.placeholder || `Enable ${field.label}`}
          </span>
          <div
            className={`w-10 h-5 rounded-full p-0.5 transition-colors ${
              isChecked ? 'bg-[#FF3B00]' : 'bg-white/20'
            }`}
          >
            <div
              className={`w-4 h-4 rounded-full bg-white transition-transform ${
                isChecked ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </div>
        </button>
      );
    }

    // 7. FILE UPLOADS
    case 'file': {
      const allowedTypes = field.validation_rules?.allowed_file_types?.join(',') || '.pdf,.jpg,.jpeg,.png';

      return (
        <div className="space-y-3">
          <label className="block border-2 border-dashed border-white/20 hover:border-[#FF3B00]/60 rounded-2xl p-4 text-center cursor-pointer bg-black/20 hover:bg-black/40 transition-all">
            <input
              type="file"
              multiple
              accept={allowedTypes}
              disabled={disabled}
              onChange={handleFileUpload}
              className="hidden"
            />
            <img src="/assets/3d/doc-plus-3d.png" alt="Upload" className="w-10 h-10 object-contain mx-auto mb-1.5" />
            <div className="text-xs font-semibold text-white">
              Click or drag files here to upload
            </div>
            <div className="text-[11px] text-neutral-400 mt-0.5">
              Supports {allowedTypes.replace(/\./g, ' ').toUpperCase()} (Max 50MB)
            </div>
          </label>

          {/* Uploaded File Pill list */}
          {uploadedFiles.length > 0 && (
            <div className="space-y-1.5">
              {uploadedFiles.map((file, idx) => {
                const isPdf = file.type === 'application/pdf';
                const sizeKb = Math.round(file.size / 1024);

                return (
                  <div
                    key={`${file.name}-${idx}`}
                    className="p-2.5 rounded-xl bg-black/40 border border-white/10 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {isPdf ? (
                        <img src="/assets/3d/doc-3d.png" alt="PDF Document" className="w-4 h-4 object-contain shrink-0" />
                      ) : (
                        <ImageIcon className="w-4 h-4 text-sky-400 shrink-0" />
                      )}
                      <div className="truncate">
                        <span className="font-medium text-white truncate block">
                          {file.name}
                        </span>
                        <span className="text-[10px] text-neutral-400 font-mono">
                          {sizeKb > 1024 ? `${(sizeKb / 1024).toFixed(1)} MB` : `${sizeKb} KB`}
                        </span>
                      </div>
                    </div>

                    {!disabled && (
                      <button
                        type="button"
                        onClick={() => removeFile(idx)}
                        className="p-1 rounded-lg hover:bg-white/10 text-neutral-400 hover:text-rose-400 transition-colors"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      );
    }

    // 8. TEXTAREA
    case 'textarea':
      return (
        <textarea
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          rows={3}
          placeholder={field.placeholder || 'Enter details...'}
          className="w-full text-xs bg-black/40 border border-white/15 rounded-xl px-3.5 py-2.5 text-white placeholder-neutral-500 focus:outline-none focus:border-[#FF3B00]/60 resize-none transition-colors"
        />
      );

    // 9. DATE FIELD
    case 'date':
      return (
        <input
          type="date"
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          className="w-full text-xs bg-black/40 border border-white/15 rounded-xl px-3 py-2.5 text-white focus:outline-none focus:border-[#FF3B00]/60"
        />
      );

    // 10. DEFAULT TEXT INPUT
    case 'text':
    default:
      return (
        <input
          type="text"
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          placeholder={field.placeholder || `Enter ${field.label}...`}
          className={`w-full text-xs bg-black/40 border rounded-xl px-3.5 py-2.5 text-white placeholder-neutral-500 focus:outline-none focus:border-[#FF3B00]/60 transition-colors ${
            error ? 'border-rose-500/60' : 'border-white/15'
          }`}
        />
      );
  }
}
