'use client';

import { ChangeEvent, FormEvent, MouseEvent, useCallback, useState } from 'react';
import { HYDERABAD_PRESETS } from '@/lib/hyderabadPresets';
import { BookingPriority, CreateBookingPayload } from '@/types/dispatch';

interface CreateBookingFormProps {
  readonly onCreate: (payload: CreateBookingPayload) => Promise<void>;
}

interface BookingFormState {
  readonly patientName: string;
  readonly phone: string;
  readonly pickupLat: string;
  readonly pickupLng: string;
  readonly destinationHospital: string;
  readonly priority: BookingPriority;
}

type EditableTextField =
  | 'patientName'
  | 'phone'
  | 'pickupLat'
  | 'pickupLng'
  | 'destinationHospital';

const PRIORITY_LEVELS: readonly BookingPriority[] = [
  'critical',
  'urgent',
  'normal'
];

const INITIAL_FORM_STATE: BookingFormState = {
  patientName: '',
  phone: '',
  pickupLat: '17.4126',
  pickupLng: '78.4483',
  destinationHospital: 'Care Hospitals, Banjara Hills',
  priority: 'critical'
};

function applyPresetUpdate(
  prev: BookingFormState,
  presetIndexText: string
): BookingFormState {
  if (presetIndexText === '') {
    return prev;
  }
  const preset = HYDERABAD_PRESETS[Number(presetIndexText)];
  if (!preset) {
    return prev;
  }
  return {
    ...prev,
    pickupLat: String(preset.lat),
    pickupLng: String(preset.lng),
    destinationHospital: preset.hospital
  };
}

function applyTextFieldUpdate(
  prev: BookingFormState,
  field: EditableTextField,
  value: string
): BookingFormState {
  return {
    ...prev,
    [field]: value
  };
}

function applyPriorityUpdate(
  prev: BookingFormState,
  priority: BookingPriority
): BookingFormState {
  return {
    ...prev,
    priority
  };
}

function clearPatientFields(prev: BookingFormState): BookingFormState {
  return {
    ...prev,
    patientName: '',
    phone: ''
  };
}

function buildBookingPayload(form: BookingFormState): CreateBookingPayload {
  return {
    patientName: form.patientName.trim(),
    phone: form.phone.trim(),
    pickupLat: Number(form.pickupLat),
    pickupLng: Number(form.pickupLng),
    destinationHospital: form.destinationHospital.trim(),
    priority: form.priority
  };
}

function getPriorityButtonStyle(
  level: BookingPriority,
  isSelected: boolean
): string {
  if (level === 'critical') {
    return isSelected
      ? 'border-red-700 bg-red-600 text-white shadow-xs'
      : 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100';
  }
  if (level === 'urgent') {
    return isSelected
      ? 'border-rose-600 bg-rose-500 text-white shadow-xs'
      : 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100';
  }
  return isSelected
    ? 'border-red-900 bg-red-900 text-white shadow-xs'
    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100';
}

export function CreateBookingForm({ onCreate }: CreateBookingFormProps) {
  const [form, setForm] = useState<BookingFormState>(INITIAL_FORM_STATE);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const handlePresetChange = useCallback(
    (e: ChangeEvent<HTMLSelectElement>) => {
      const value = e.currentTarget.value;
      setForm((prev) => applyPresetUpdate(prev, value));
    },
    []
  );

  const handleFieldChange = useCallback((e: ChangeEvent<HTMLInputElement>) => {
    const field = e.currentTarget.dataset.field as EditableTextField | undefined;
    if (!field) {
      return;
    }
    const value = e.currentTarget.value;
    setForm((prev) => applyTextFieldUpdate(prev, field, value));
  }, []);

  const handlePriorityClick = useCallback(
    (e: MouseEvent<HTMLButtonElement>) => {
      const nextPriority = e.currentTarget.dataset.priority as
        | BookingPriority
        | undefined;
      if (!nextPriority) {
        return;
      }
      setForm((prev) => applyPriorityUpdate(prev, nextPriority));
    },
    []
  );

  const handleFormSubmit = useCallback(
    async (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      setFormError(null);
      setSubmitting(true);

      try {
        await onCreate(buildBookingPayload(form));
        setForm(clearPatientFields);
      } catch (error) {
        setFormError(
          error instanceof Error ? error.message : 'Failed to create booking'
        );
      } finally {
        setSubmitting(false);
      }
    },
    [form, onCreate]
  );

  return (
    <section className="overflow-hidden rounded-xl border border-red-200 bg-white shadow-xs">
      <div className="flex items-center justify-between border-b border-red-100 bg-red-50/80 px-4 py-3">
        <h2 className="text-sm font-semibold text-red-950">
          New Emergency Booking
        </h2>
        <span className="rounded bg-red-100 px-2 py-0.5 text-[11px] font-medium text-red-700">
          Made-up data only
        </span>
      </div>

      <div className="p-4">
        <div className="mb-3">
          <label className="mb-1 block text-xs font-medium text-slate-600">
            Quick Hyderabad Location Preset
          </label>
          <select
            aria-label="Hyderabad Location Preset"
            defaultValue=""
            onChange={handlePresetChange}
            className="w-full rounded-lg border border-red-200 bg-rose-50/40 px-2.5 py-1.5 text-xs text-slate-800 focus:border-red-600 focus:outline-none"
          >
            <option value="" disabled>
              Select a preset hub &amp; hospital...
            </option>
            {HYDERABAD_PRESETS.map((preset, idx) => (
              <option key={preset.label} value={idx}>
                {preset.label}
              </option>
            ))}
          </select>
        </div>

        <form onSubmit={handleFormSubmit} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Patient Name
            </label>
            <input
              type="text"
              required
              data-field="patientName"
              value={form.patientName}
              onChange={handleFieldChange}
              placeholder="e.g. Aarav Sharma"
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-red-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Phone Number
            </label>
            <input
              type="text"
              required
              data-field="phone"
              value={form.phone}
              onChange={handleFieldChange}
              placeholder="e.g. +91-9848012345"
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-red-600 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Pickup Lat
              </label>
              <input
                type="number"
                step="any"
                required
                data-field="pickupLat"
                value={form.pickupLat}
                onChange={handleFieldChange}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm text-slate-900 focus:border-red-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Pickup Lng
              </label>
              <input
                type="number"
                step="any"
                required
                data-field="pickupLng"
                value={form.pickupLng}
                onChange={handleFieldChange}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm text-slate-900 focus:border-red-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Destination Hospital
            </label>
            <input
              type="text"
              required
              data-field="destinationHospital"
              value={form.destinationHospital}
              onChange={handleFieldChange}
              placeholder="e.g. Apollo Hospitals, Jubilee Hills"
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-red-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Priority
            </label>
            <div className="grid grid-cols-3 gap-2">
              {PRIORITY_LEVELS.map((level) => (
                <button
                  key={level}
                  type="button"
                  data-priority={level}
                  onClick={handlePriorityClick}
                  className={`rounded-lg border px-2 py-1.5 text-xs font-semibold capitalize transition ${getPriorityButtonStyle(
                    level,
                    form.priority === level
                  )}`}
                >
                  {level}
                </button>
              ))}
            </div>
          </div>

          {formError && (
            <div
              role="alert"
              className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800"
            >
              {formError}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? 'Creating Booking...' : 'Create Booking'}
          </button>
        </form>
      </div>
    </section>
  );
}
