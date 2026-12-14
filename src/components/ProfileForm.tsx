'use client'

import { useState, useTransition, useEffect, useRef } from 'react';
import { useUser } from '@clerk/nextjs';
import Link from 'next/link';
import { updateProfile } from '../app/dashboard/profile/actions';
import { UserType, type User } from '@/types/models';
import { normalizePhone, studyYears } from '@/lib/registration-profile';
import Field from '@/components/ui/Field';
import ErrorSummary, { type FormIssue } from '@/components/ui/ErrorSummary';
import { useReturnTo } from '@/hooks/useReturnTo';

/** Labels of the study fields change with the participant's category. */
const STUDY_LABELS: Record<UserType, { institution: string; institutionHint: string; unit: string; unitHint: string; year: string }> = {
  student: { institution: 'Universitate', institutionHint: 'Ex.: UMF „Carol Davila” București', unit: 'Facultate', unitHint: 'Ex.: Medicină', year: 'An de studiu' },
  elev: { institution: 'Liceu', institutionHint: 'Numele liceului', unit: 'Profil', unitHint: 'Ex.: Real · Științe ale naturii', year: 'Clasa' },
  rezident: { institution: 'Spital / unitate', institutionHint: 'Unde îți desfășori rezidențiatul', unit: 'Specialitate', unitHint: 'Ex.: Chirurgie generală', year: 'An de rezidențiat' },
};
const CATEGORIES: { value: UserType; label: string }[] = [
  { value: 'student', label: 'Student' },
  { value: 'elev', label: 'Elev' },
  { value: 'rezident', label: 'Rezident' },
];
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
const yearLabel = (userType: UserType, year: number) => userType === 'elev' ? `a ${ROMAN[year]}-a` : `Anul ${ROMAN[year]}`;

type FieldName = 'firstName' | 'lastName' | 'phone' | 'institution';
type FieldErrors = Partial<Record<FieldName, string>>;

/** Mirrors the server rules in registration-profile so most mistakes never leave the page. */
function validate(values: Record<FieldName, string>, institutionLabel: string): FieldErrors {
  const errors: FieldErrors = {};
  if (!values.firstName.trim()) errors.firstName = 'Completează prenumele.';
  if (!values.lastName.trim()) errors.lastName = 'Completează numele.';
  if (!values.phone.trim()) errors.phone = 'Completează numărul de telefon.';
  else if (normalizePhone(values.phone) === null) errors.phone = 'Numărul de telefon trebuie să aibă între 9 și 15 cifre.';
  if (values.institution.trim().length < 2) errors.institution = `Completează câmpul „${institutionLabel}”.`;
  return errors;
}

interface ProfileFormProps {
  /** Loaded once by the page, so the form and the account summary share one record. */
  mongoUser: User | null;
  /** Called after a successful save so the page can reload the record. */
  onSaved?: () => void;
}

export default function ProfileForm({ mongoUser, onSaved }: ProfileFormProps) {
  const { isLoaded, user } = useUser();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [userType, setUserType] = useState<UserType>('student');
  const [phone, setPhone] = useState('');
  const [institution, setInstitution] = useState('');
  const [studyUnit, setStudyUnit] = useState('');
  const [studyYear, setStudyYear] = useState('');
  const [city, setCity] = useState('');
  const [isPending, startTransition] = useTransition();
  const [message, setMessage] = useState('');
  const [serverError, setServerError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [failedSubmits, setFailedSubmits] = useState(0);

  // Set when the visitor came from checkout (?redirect_url=/payment).
  const returnTo = useReturnTo();
  // Seed the fields once per account. Re-seeding whenever the Clerk user or the
  // record changes (e.g. after user.reload()) reverted just-saved edits.
  const seededFor = useRef<string | null>(null);

  useEffect(() => {
    if (mongoUser && seededFor.current !== mongoUser.clerkId) {
      seededFor.current = mongoUser.clerkId;
      setFirstName(mongoUser.firstName ?? '');
      setLastName(mongoUser.lastName ?? '');
      setUserType((mongoUser.userType as UserType | undefined) ?? 'student');
      setPhone(mongoUser.phone ?? '');
      setInstitution(mongoUser.institution ?? '');
      setStudyUnit(mongoUser.studyUnit ?? '');
      setStudyYear(mongoUser.studyYear ? String(mongoUser.studyYear) : '');
      setCity(mongoUser.city ?? '');
    }
  }, [mongoUser]);

  const changeCategory = (next: UserType) => {
    setUserType(next);
    // A school class is not a year of study: keep the year only if it still applies.
    if (!studyYears(next).includes(Number(studyYear))) setStudyYear('');
  };

  const labels = STUDY_LABELS[userType];

  // Fixing a field clears its message right away; the summary keeps the rest.
  const clearError = (name: FieldName) => {
    if (!fieldErrors[name]) return;
    setFieldErrors(current => {
      const next = { ...current };
      delete next[name];
      return next;
    });
  };

  // Submitted by hand rather than through the form's `action`: React resets a
  // form after an action, which blanks the controlled year <select>.
  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMessage('');
    setServerError('');

    const errors = validate({ firstName, lastName, phone, institution }, labels.institution);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      setFailedSubmits(count => count + 1);
      return;
    }

    const formData = new FormData(event.currentTarget);
    startTransition(async () => {
      try {
        const result = await updateProfile(formData);
        if (!result.success) {
          setServerError(result.message);
          setFailedSubmits(count => count + 1);
          return;
        }
        setMessage(result.message);
        onSaved?.();
        await user?.reload();
      } catch (err) {
        console.error('Error updating profile:', err);
        setServerError('A apărut o eroare la actualizarea profilului.');
        setFailedSubmits(count => count + 1);
      }
    });
  };

  if (!isLoaded) {
    return null;
  }

  const issues: FormIssue[] = serverError
    ? [{ message: serverError }]
    : (['firstName', 'lastName', 'phone', 'institution'] as const)
        .filter(name => fieldErrors[name])
        .map(name => ({ fieldId: name, message: fieldErrors[name]! }));

  const sectionClass = 'rounded-xl border border-border bg-card p-4 sm:p-6';

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6">
      <ErrorSummary issues={issues} focusKey={failedSubmits} />

      <div aria-live="polite">
        {message && (
          <div className="rounded-lg border border-success/40 bg-success/10 px-4 py-3 text-sm text-foreground">
            <p>{message}</p>
            {returnTo && (
              <Link href={returnTo} className="btn-primary mt-3 w-full sm:w-auto">
                {returnTo.startsWith('/payment') ? 'Continuă la plată' : 'Continuă'}
              </Link>
            )}
          </div>
        )}
      </div>

      <section aria-labelledby="profile-personal" className={sectionClass}>
        <h2 id="profile-personal" className="text-lg font-semibold text-foreground">Date personale</h2>
        <p className="mt-1 text-sm text-muted-foreground">Numele apare pe bilet și pe diploma de participare.</p>

        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <Field id="firstName" label="Prenume" required error={fieldErrors.firstName}>
            {control => <input {...control} name="firstName" type="text" autoComplete="given-name" required maxLength={100} value={firstName} onChange={(e) => { setFirstName(e.target.value); clearError('firstName'); }} className="field" />}
          </Field>

          <Field id="lastName" label="Nume" required error={fieldErrors.lastName}>
            {control => <input {...control} name="lastName" type="text" autoComplete="family-name" required maxLength={100} value={lastName} onChange={(e) => { setLastName(e.target.value); clearError('lastName'); }} className="field" />}
          </Field>

          <Field id="email" label="Adresa de email" description="Se schimbă doar din setările contului de autentificare.">
            {control => <input {...control} name="email" type="email" value={user?.primaryEmailAddress?.emailAddress || ''} disabled className="field" />}
          </Field>

          <Field id="phone" label="Telefon" required description="Doar pentru anunțuri urgente despre eveniment." error={fieldErrors.phone}>
            {control => <input {...control} name="phone" type="tel" inputMode="tel" autoComplete="tel" required maxLength={25} value={phone} onChange={(e) => { setPhone(e.target.value); clearError('phone'); }} className="field" placeholder="07xx xxx xxx" />}
          </Field>
        </div>
      </section>

      <section aria-labelledby="profile-studies" className={sectionClass}>
        <h2 id="profile-studies" className="text-lg font-semibold text-foreground">Studii</h2>
        <p className="mt-1 text-sm text-muted-foreground">Câmpurile de mai jos se schimbă după categoria aleasă.</p>

        <fieldset className="mt-5">
          <legend className="mb-1.5 text-sm font-medium text-foreground">Categorie<span className="ml-0.5 text-muted-foreground" aria-hidden="true">*</span></legend>
          <div className="grid grid-cols-3 gap-2">
            {CATEGORIES.map(({ value, label }) => (
              <label
                key={value}
                data-checked={userType === value ? '' : undefined}
                className="flex min-h-12 cursor-pointer items-center justify-center rounded-lg border border-border bg-background px-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring data-[checked]:border-accent data-[checked]:bg-accent/10 data-[checked]:text-foreground motion-reduce:transition-none"
              >
                <input type="radio" name="userType" value={value} checked={userType === value} onChange={() => changeCategory(value)} className="sr-only" />
                {label}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <Field id="institution" label={labels.institution} required className="sm:col-span-2" error={fieldErrors.institution}>
            {control => <input {...control} name="institution" type="text" autoComplete="organization" required minLength={2} maxLength={150} value={institution} onChange={(e) => { setInstitution(e.target.value); clearError('institution'); }} className="field" placeholder={labels.institutionHint} />}
          </Field>

          <Field id="studyUnit" label={labels.unit}>
            {control => <input {...control} name="studyUnit" type="text" maxLength={150} value={studyUnit} onChange={(e) => setStudyUnit(e.target.value)} className="field" placeholder={labels.unitHint} />}
          </Field>

          <Field id="studyYear" label={labels.year}>
            {control => (
              <select {...control} name="studyYear" value={studyYear} onChange={(e) => setStudyYear(e.target.value)} className="field">
                <option value="">Alege…</option>
                {studyYears(userType).map(year => <option key={year} value={year}>{yearLabel(userType, year)}</option>)}
              </select>
            )}
          </Field>

          <Field id="city" label="Oraș">
            {control => <input {...control} name="city" type="text" autoComplete="address-level2" maxLength={100} value={city} onChange={(e) => setCity(e.target.value)} className="field" placeholder="Ex.: București" />}
          </Field>
        </div>
      </section>

      {/* Pinned above the tab bar on phones so saving never needs a scroll back. */}
      <div className="sticky bottom-[var(--tabbar-h)] z-10 -mx-5 border-t border-border bg-background/95 px-5 py-3 sm:static sm:mx-0 sm:flex sm:items-center sm:justify-between sm:gap-4 sm:border-0 sm:bg-transparent sm:px-0 sm:py-0">
        <p className="hidden text-sm text-muted-foreground sm:block">
          Câmpurile marcate cu * sunt necesare pentru a cumpăra bilet.
        </p>
        <button type="submit" disabled={isPending} aria-busy={isPending} className="btn-primary w-full sm:w-auto">
          {isPending ? (
            <>
              <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent motion-reduce:animate-none" />
              Se salvează…
            </>
          ) : 'Salvează modificările'}
        </button>
      </div>
      <p className="text-sm text-muted-foreground sm:hidden">Câmpurile marcate cu * sunt necesare pentru a cumpăra bilet.</p>
    </form>
  );
}
