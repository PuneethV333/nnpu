import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Check, CircleCheck, Copy, Mail, Phone } from 'lucide-react';
import { college, combinations } from '@/data/college';
import { cn } from '@/lib/cn';
import {
  buttonPrimaryClass,
  buttonSecondaryClass,
  fieldClass,
  fieldLabelClass,
} from '@/lib/siteStyles';

type EnquiryField =
  | 'name'
  | 'phone'
  | 'email'
  | 'applyingFor'
  | 'programme'
  | 'message';

type EnquiryValues = Record<EnquiryField, string>;

const initialValues: EnquiryValues = {
  name: '',
  phone: '',
  email: '',
  applyingFor: '1st PUC',
  programme: 'Not sure yet',
  message: '',
};

const programmeOptions = [
  'Not sure yet',
  ...combinations.map((combination) => `${combination.code} — ${combination.name}`),
];

const validate = (values: EnquiryValues): Partial<Record<EnquiryField, string>> => {
  const errors: Partial<Record<EnquiryField, string>> = {};

  if (values.name.trim().length < 2) {
    errors.name = 'Enter the student’s full name.';
  }

  const digits = values.phone.replace(/\D/g, '');
  const national =
    digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;
  if (!/^[6-9]\d{9}$/.test(national)) {
    errors.phone = 'Enter a 10-digit Indian mobile number.';
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) {
    errors.email = 'Enter a valid email address so we can reply.';
  }

  return errors;
};

const buildSummary = (values: EnquiryValues): string =>
  [
    `Name: ${values.name.trim()}`,
    `Phone: ${values.phone.trim()}`,
    `Email: ${values.email.trim()}`,
    `Applying for: ${values.applyingFor}`,
    `Programme: ${values.programme}`,
    values.message.trim() ? `Message: ${values.message.trim()}` : '',
  ]
    .filter(Boolean)
    .join('\n');

const buildMailto = (values: EnquiryValues): string => {
  const subject = `Admission enquiry — ${values.applyingFor} (${values.programme.split(' — ')[0]})`;
  return `mailto:${college.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(buildSummary(values))}`;
};

/**
 * Fallback for browsers that refuse the async Clipboard API (no permission, or
 * an embedded view). Runs inside the click handler so the copy still counts as
 * user-initiated.
 */
const copyWithSelection = (text: string): boolean => {
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.top = '0';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    area.remove();
  }
};

/**
 * Admissions enquiry, end to end with no server: validated in the browser,
 * then handed to the visitor's mail app as a pre-filled draft addressed to the
 * college office. Nothing is stored or sent without them pressing send.
 */
export const EnquiryForm = () => {
  const baseId = useId();
  const [values, setValues] = useState<EnquiryValues>(initialValues);
  const [errors, setErrors] = useState<Partial<Record<EnquiryField, string>>>({});
  const [mailtoHref, setMailtoHref] = useState<string | null>(null);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const successCardRef = useRef<HTMLDivElement>(null);
  const successHeadingRef = useRef<HTMLHeadingElement>(null);

  /**
   * The form is much taller than the confirmation that replaces it, so the
   * browser's scroll position leaves the confirmation tucked under the sticky
   * header. Bring it to the top of the viewport and put keyboard focus on it.
   */
  useEffect(() => {
    if (!mailtoHref) return;
    successCardRef.current?.scrollIntoView({ block: 'start' });
    successHeadingRef.current?.focus({ preventScroll: true });
  }, [mailtoHref]);

  const fieldId = (field: EnquiryField) => `${baseId}-${field}`;
  const errorId = (field: EnquiryField) => `${baseId}-${field}-error`;

  const update = (field: EnquiryField, value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors = validate(values);
    setErrors(nextErrors);

    const firstInvalid = (Object.keys(nextErrors) as EnquiryField[])[0];
    if (firstInvalid) {
      document.getElementById(fieldId(firstInvalid))?.focus();
      return;
    }

    const href = buildMailto(values);
    setMailtoHref(href);
    window.location.href = href;
  };

  const copySummary = async () => {
    const text = buildSummary(values);
    let copied = false;
    try {
      await navigator.clipboard.writeText(text);
      copied = true;
    } catch {
      copied = copyWithSelection(text);
    }

    setCopyState(copied ? 'copied' : 'failed');
    if (copied) {
      window.setTimeout(() => setCopyState('idle'), 2500);
    }
  };

  const describedBy = (field: EnquiryField) =>
    errors[field] ? errorId(field) : undefined;

  if (mailtoHref) {
    return (
      <div
        ref={successCardRef}
        className="scroll-mt-32 rounded-3xl border border-border bg-card p-6 sm:p-8"
      >
        <span className="inline-flex size-11 items-center justify-center rounded-full bg-accent-soft text-accent">
          <CircleCheck className="size-6" aria-hidden="true" />
        </span>
        <h3
          ref={successHeadingRef}
          tabIndex={-1}
          className="mt-5 font-display text-3xl text-primary focus:outline-none"
        >
          Your email is ready to send
        </h3>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          A draft addressed to{' '}
          <span className="font-semibold text-primary">{college.email}</span> has
          been opened in your mail app. Press send there and the admissions
          office will get back to you. If nothing opened, use the buttons below.
        </p>

        <div className="mt-6 flex flex-wrap gap-3">
          <a href={mailtoHref} className={buttonPrimaryClass}>
            <Mail className="size-4" aria-hidden="true" />
            Open the draft again
          </a>
          <button type="button" onClick={copySummary} className={buttonSecondaryClass}>
            {copyState === 'copied' ? (
              <Check className="size-4 text-success" aria-hidden="true" />
            ) : (
              <Copy className="size-4" aria-hidden="true" />
            )}
            {copyState === 'copied'
              ? 'Copied'
              : copyState === 'failed'
                ? 'Try copying again'
                : 'Copy enquiry'}
          </button>
        </div>
        {copyState === 'failed' && (
          <p className="mt-3 text-xs font-medium text-destructive-strong">
            Couldn’t copy automatically. Use “Open the draft again” to send your
            details.
          </p>
        )}
        <p aria-live="polite" className="sr-only">
          {copyState === 'copied'
            ? 'Enquiry copied to clipboard.'
            : copyState === 'failed'
              ? 'Could not copy automatically. Use the draft to send your enquiry.'
              : ''}
        </p>

        <div className="mt-6 flex flex-col gap-2 border-t border-border pt-5 text-sm text-muted-foreground sm:flex-row sm:items-center sm:gap-5">
          <a
            href={college.phones[0].href}
            className="inline-flex items-center gap-2 font-semibold text-primary hover:text-accent"
          >
            <Phone className="size-4" aria-hidden="true" />
            {college.phones[0].display}
          </a>
          <button
            type="button"
            onClick={() => {
              setMailtoHref(null);
              setCopyState('idle');
            }}
            className="self-start text-sm font-semibold text-accent hover:text-accent-strong"
          >
            Edit my details
          </button>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="rounded-3xl border border-border bg-card p-6 sm:p-8"
    >
      <p className="text-[11px] font-semibold tracking-[0.2em] text-accent uppercase">
        Admissions enquiry
      </p>
      <h3 className="mt-2 font-display text-3xl text-primary">
        Tell us who you’re asking for
      </h3>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        Fill this in and we’ll open a pre-written email to the admissions office.
        You can also call us directly on{' '}
        <a
          href={college.phones[0].href}
          className="font-semibold text-primary hover:text-accent"
        >
          {college.phones[0].display}
        </a>{' '}
        or{' '}
        <a
          href={college.phones[1].href}
          className="font-semibold text-primary hover:text-accent"
        >
          {college.phones[1].display}
        </a>
        .
      </p>

      <div className="mt-7 grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor={fieldId('name')} className={fieldLabelClass}>
            Student’s name
          </label>
          <input
            id={fieldId('name')}
            name="name"
            type="text"
            autoComplete="name"
            value={values.name}
            onChange={(event) => update('name', event.target.value)}
            aria-invalid={errors.name ? true : undefined}
            aria-describedby={describedBy('name')}
            className={cn(fieldClass, 'mt-2', errors.name && 'border-destructive')}
            placeholder="e.g. Kavya R."
          />
          {errors.name && (
            <p id={errorId('name')} className="mt-1.5 text-xs font-medium text-destructive-strong">
              {errors.name}
            </p>
          )}
        </div>

        <div>
          <label htmlFor={fieldId('phone')} className={fieldLabelClass}>
            Mobile number
          </label>
          <input
            id={fieldId('phone')}
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            value={values.phone}
            onChange={(event) => update('phone', event.target.value)}
            aria-invalid={errors.phone ? true : undefined}
            aria-describedby={describedBy('phone')}
            className={cn(fieldClass, 'mt-2', errors.phone && 'border-destructive')}
            placeholder="10-digit mobile number"
          />
          {errors.phone && (
            <p id={errorId('phone')} className="mt-1.5 text-xs font-medium text-destructive-strong">
              {errors.phone}
            </p>
          )}
        </div>

        <div>
          <label htmlFor={fieldId('email')} className={fieldLabelClass}>
            Email
          </label>
          <input
            id={fieldId('email')}
            name="email"
            type="email"
            autoComplete="email"
            value={values.email}
            onChange={(event) => update('email', event.target.value)}
            aria-invalid={errors.email ? true : undefined}
            aria-describedby={describedBy('email')}
            className={cn(fieldClass, 'mt-2', errors.email && 'border-destructive')}
            placeholder="you@example.com"
          />
          {errors.email && (
            <p id={errorId('email')} className="mt-1.5 text-xs font-medium text-destructive-strong">
              {errors.email}
            </p>
          )}
        </div>

        <div>
          <label htmlFor={fieldId('applyingFor')} className={fieldLabelClass}>
            Applying for
          </label>
          <select
            id={fieldId('applyingFor')}
            name="applyingFor"
            value={values.applyingFor}
            onChange={(event) => update('applyingFor', event.target.value)}
            className={cn(fieldClass, 'mt-2')}
          >
            <option>1st PUC</option>
            <option>2nd PUC</option>
          </select>
        </div>

        <div className="sm:col-span-2">
          <label htmlFor={fieldId('programme')} className={fieldLabelClass}>
            Combination of interest
          </label>
          <select
            id={fieldId('programme')}
            name="programme"
            value={values.programme}
            onChange={(event) => update('programme', event.target.value)}
            className={cn(fieldClass, 'mt-2')}
          >
            {programmeOptions.map((option) => (
              <option key={option}>{option}</option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-2">
          <label htmlFor={fieldId('message')} className={fieldLabelClass}>
            Anything we should know? <span className="font-normal text-muted-foreground">(optional)</span>
          </label>
          <textarea
            id={fieldId('message')}
            name="message"
            rows={3}
            value={values.message}
            onChange={(event) => update('message', event.target.value)}
            className={cn(fieldClass, 'mt-2 resize-y')}
            placeholder="Second language preference, questions about fees, a good time to call…"
          />
        </div>
      </div>

      <button type="submit" className={cn(buttonPrimaryClass, 'mt-7 w-full sm:w-auto')}>
        <Mail className="size-4" aria-hidden="true" />
        Prepare my enquiry email
      </button>
      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
        This opens your own email app with the message written out. Nothing is
        sent to the college until you press send there.
      </p>
    </form>
  );
};
