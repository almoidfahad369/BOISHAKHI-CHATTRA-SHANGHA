'use client'
import Link from 'next/link'
import { useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Camera, FileText } from 'lucide-react'
import { submitApplication } from '@/actions/membership'
import { useI18n } from '@/components/i18n-provider'
import { Button } from '@/components/ui/button'
import { Field, Input, Select, Textarea } from '@/components/ui/form'
import { prepareFile } from '@/lib/files'
import { OPTIONS } from '@/lib/labels'
import { registrationSchema, type RegistrationInput } from '@/lib/schemas'
import type { Row } from '@/lib/utils'

const Part = ({ title, children }: { title: string; children: ReactNode }) => <fieldset className="grid gap-5 border-t pt-6 sm:grid-cols-2"><legend className="float-left mb-1 font-display text-2xl font-bold sm:col-span-2">{title}</legend>{children}</fieldset>

export function RegisterForm({ areas }: { areas: Row[] }) {
  const { t, f, locale } = useI18n()
  const schema = useMemo(() => registrationSchema(t), [t])
  const [pending, start] = useTransition()
  const [files, setFiles] = useState<{ photo?: File; proof?: File }>({}); const [preview, setPreview] = useState(''); const [photoError, setPhotoError] = useState('')
  const [failure, setFailure] = useState(''); const [done, setDone] = useState<{ application_no: string; strict: boolean } | null>(null)
  const top = useRef<HTMLDivElement>(null)
  const { register, handleSubmit, control, setError, formState: { errors } } = useForm<RegistrationInput>({
    resolver: zodResolver(schema) as any,
    defaultValues: { full_name_bn: '', full_name_en: '', father_name: '', mother_name: '', mobile: '', email: '', dob: '', blood_group: '', profession: '', membership_type: 'general', area_id: '', custom_locality: '', full_address: '', password: '' },
  })
  const areaId = useWatch({ control, name: 'area_id' })
  const other = areas.find((a) => a.id === areaId)?.is_other
  useEffect(() => { if (done) top.current?.focus() }, [done])

  const choose = async (kind: 'photo' | 'proof', file?: File) => {
    if (!file) return
    try {
      const ready = await prepareFile(file, kind === 'photo' ? 900 : 1600)
      if (ready.size > 3 * 1024 * 1024) throw new Error()
      setFiles((x) => ({ ...x, [kind]: ready }))
      if (kind === 'photo') { setPreview(URL.createObjectURL(ready)); setPhotoError('') }
    } catch { setFailure(t('ফাইলটি পড়া যায়নি। JPG, PNG ছবি বা ৩ এমবির ছোট PDF দিন।', 'That file could not be read. Use a JPG or PNG photo, or a PDF under 3 MB.')) }
  }
  const submit = handleSubmit((values) => {
    if (!files.photo) { setPhotoError(t('আপনার ছবি দিন', 'Add your photo')); document.getElementById('photo')?.focus(); return }
    if (other && !values.custom_locality.trim()) { setError('custom_locality', { message: t('আপনার এলাকার নাম লিখুন', 'Write the name of your locality') }, { shouldFocus: true }); return }
    const body = new FormData()
    for (const [k, v] of Object.entries(values)) body.append(k, String(v))
    body.append('photo', files.photo); if (files.proof) body.append('proof', files.proof)
    setFailure('')
    start(async () => {
      try { const r = await submitApplication(body); if (r.ok) setDone(r.data!); else setFailure(r.error) } catch { setFailure(t('ইন্টারনেট সংযোগ বিচ্ছিন্ন হয়েছে। আবার জমা দিন, আপনার লেখা তথ্য মুছে যায়নি।', 'The connection dropped. Submit again; your answers are still here.')) }
    })
  }, () => { if (!files.photo) setPhotoError(t('আপনার ছবি দিন', 'Add your photo')) })

  if (done) return (
    <div ref={top} tabIndex={-1} className="rounded-lg border-2 border-brand p-6 outline-none sm:p-9">
      <h2 className="text-3xl">{t('আবেদন জমা হয়েছে', 'Application submitted')}</h2>
      <p className="mt-4 text-muted-foreground">{t('আবেদন নম্বর', 'Application number')}</p><p className="tnum text-4xl font-extrabold text-brand">{done.application_no}</p>
      <p className="mt-4 max-w-[60ch]">{t('নম্বরটি লিখে রাখুন। মেম্বার অ্যাডমিন ঠিকানা যাচাই করবেন, এরপর কমিটি অনুমোদন দেবে। মোবাইল নম্বর ও আপনার দেওয়া পাসওয়ার্ড দিয়ে লগইন করে অবস্থা দেখতে পারবেন।', 'Write this number down. The Member Admin will check your address, then the committee approves. Log in with your mobile number and password to follow the progress.')}</p>
      {done.strict && <p className="mt-3 max-w-[60ch] rounded-md bg-gold/35 px-4 py-3">{t('আপনি তালিকার বাইরের এলাকা দিয়েছেন, তাই যাচাইয়ে একটু বেশি সময় লাগতে পারে।', 'Your area is outside the list, so checking may take a little longer.')}</p>}
      <div className="mt-6 flex flex-wrap gap-3"><Button asChild><Link href="/login">{t('লগইন করুন', 'Log in')}</Link></Button><Button asChild variant="outline"><Link href="/">{t('হোম পাতা', 'Home page')}</Link></Button></div>
    </div>
  )
  const e = (k: keyof RegistrationInput) => errors[k]?.message as string | undefined
  return (
    <form onSubmit={submit} noValidate className="grid gap-9">
      <Part title={t('আপনার পরিচয়', 'About you')}>
        <Field label={t('পুরো নাম (বাংলা)', 'Full name (Bengali)')} required error={e('full_name_bn')}>{(p) => <Input {...p} {...register('full_name_bn')} autoComplete="name" />}</Field>
        <Field label={t('পুরো নাম (ইংরেজি)', 'Full name (English)')} required error={e('full_name_en')}>{(p) => <Input {...p} {...register('full_name_en')} />}</Field>
        <Field label={t('পিতার নাম', "Father's name")} required error={e('father_name')}>{(p) => <Input {...p} {...register('father_name')} />}</Field>
        <Field label={t('মাতার নাম', "Mother's name")} required error={e('mother_name')}>{(p) => <Input {...p} {...register('mother_name')} />}</Field>
        <Field label={t('জন্ম তারিখ', 'Date of birth')} required error={e('dob')}>{(p) => <Input {...p} {...register('dob')} type="date" />}</Field>
        <Field label={t('রক্তের গ্রুপ', 'Blood group')} error={e('blood_group')}>{(p) => <Select {...p} {...register('blood_group')}><option value="">{t('জানা নেই', 'Not known')}</option>{OPTIONS.blood.map(([v]) => <option key={v}>{v}</option>)}</Select>}</Field>
        <Field label={t('পেশা', 'Occupation')} error={e('profession')}>{(p) => <Input {...p} {...register('profession')} />}</Field>
        <Field label={t('সদস্যপদের ধরন', 'Membership type')} required error={e('membership_type')}>{(p) => <Select {...p} {...register('membership_type')}>{OPTIONS.membershipType.map(([v, bn, en]) => <option key={v} value={v}>{t(bn, en)}</option>)}</Select>}</Field>
      </Part>
      <Part title={t('ঠিকানা', 'Address')}>
        <Field label={t('এলাকা', 'Area')} required error={e('area_id')} hint={t('ক্লাবের অনুমোদিত এলাকার তালিকা', "The club's approved areas")}>{(p) => <Select {...p} {...register('area_id')}><option value="">{t('এলাকা বাছাই করুন', 'Choose your area')}</option>{areas.map((a) => <option key={a.id} value={a.id}>{f.pick(a)}</option>)}</Select>}</Field>
        {other ? <Field label={t('আপনার এলাকার নাম', 'Name of your locality')} required error={e('custom_locality')} hint={t('তালিকার বাইরের এলাকা হাতে যাচাই করা হয়।', 'Areas outside the list are checked by hand.')}>{(p) => <Input {...p} {...register('custom_locality')} />}</Field> : <div className="hidden sm:block" />}
        <Field label={t('স্থায়ী ঠিকানা', 'Permanent address')} required error={e('full_address')} className="sm:col-span-2" hint={t('বাড়ি বা পাড়া, গ্রাম, ডাকঘর', 'House or neighbourhood, village, post office')}>{(p) => <Textarea {...p} {...register('full_address')} rows={3} autoComplete="street-address" />}</Field>
      </Part>
      <Part title={t('ছবি ও প্রমাণপত্র', 'Photo and proof')}>
        <div className="grid content-start gap-1.5"><label htmlFor="photo" className="font-medium">{t('আপনার ছবি', 'Your photo')}<span className="text-red" aria-hidden> *</span></label>
          <label htmlFor="photo" className="flex cursor-pointer items-center gap-4 rounded-md border border-dashed p-3 hover:bg-muted">{preview ? <img src={preview} alt={t('বাছাই করা ছবি', 'Selected photo')} className="h-24 w-20 rounded-md object-cover" /> : <span className="grid h-24 w-20 place-items-center rounded-md bg-muted"><Camera className="size-7 text-muted-foreground" aria-hidden /></span>}<span>{preview ? t('অন্য ছবি দিন', 'Choose another photo') : t('ছবি তুলুন বা বাছাই করুন', 'Take or choose a photo')}</span></label>
          <input id="photo" type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" aria-invalid={!!photoError} aria-describedby="photo-note" onChange={(x) => choose('photo', x.target.files?.[0])} />
          <p id="photo-note" className={photoError ? 'font-medium text-red' : 'text-[0.95rem] text-muted-foreground'}>{photoError || t('সদস্য কার্ডে এই ছবি থাকবে', 'This appears on your member card')}</p></div>
        <div className="grid content-start gap-1.5"><label htmlFor="proof" className="font-medium">{t('এনআইডি / জন্মসনদ / ঠিকানার প্রমাণ', 'NID, birth certificate or address proof')}</label>
          <label htmlFor="proof" className="flex cursor-pointer items-center gap-4 rounded-md border border-dashed p-3 hover:bg-muted"><span className="grid h-24 w-20 place-items-center rounded-md bg-muted"><FileText className="size-7 text-muted-foreground" aria-hidden /></span><span className="min-w-0 truncate">{files.proof ? t('ফাইল যোগ হয়েছে', 'File added') : t('ছবি বা PDF বাছাই করুন', 'Choose a photo or PDF')}</span></label>
          <input id="proof" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="sr-only" onChange={(x) => choose('proof', x.target.files?.[0])} />
          <p className="text-[0.95rem] text-muted-foreground">{t('ঐচ্ছিক, তবে দিলে যাচাই দ্রুত হয়। কেবল অনুমোদিত অ্যাডমিন দেখতে পান।', 'Optional, but it speeds up checking. Only authorised admins can see it.')}</p></div>
      </Part>
      <Part title={t('যোগাযোগ ও লগইন', 'Contact and login')}>
        <Field label={t('মোবাইল নম্বর', 'Mobile number')} required error={e('mobile')} hint={t('এই নম্বর দিয়ে লগইন করবেন', 'You will log in with this number')}>{(p) => <Input {...p} {...register('mobile')} inputMode="tel" autoComplete="tel" placeholder="01XXXXXXXXX" />}</Field>
        <Field label={t('ইমেইল', 'Email')} error={e('email')} hint={t('ঐচ্ছিক', 'Optional')}>{(p) => <Input {...p} {...register('email')} type="email" autoComplete="email" />}</Field>
        <Field label={t('পাসওয়ার্ড', 'Password')} required error={e('password')} hint={t('কমপক্ষে ৮ অক্ষর', 'At least 8 characters')}>{(p) => <Input {...p} {...register('password')} type="password" autoComplete="new-password" />}</Field>
      </Part>
      <div className="border-t pt-6">
        <label className="flex items-start gap-3"><input type="checkbox" {...register('consent')} className="mt-1.5 size-5 shrink-0 accent-brand" aria-invalid={!!errors.consent} /><span>{t('আমার দেওয়া তথ্য সঠিক। সদস্যপদ যাচাইয়ের জন্য ক্লাব এই তথ্য ব্যবহার করতে পারবে।', 'My details are correct, and the club may use them to verify my membership.')}</span></label>
        {errors.consent && <p className="mt-1 font-medium text-red">{errors.consent.message}</p>}
        {failure && <p role="alert" className="mt-4 rounded-md bg-[#d90429]/10 px-4 py-3 font-medium text-[#b00321]">{failure}</p>}
        {Object.keys(errors).length > 0 && <p role="alert" className="mt-4 font-medium text-red">{locale === 'en' ? 'Some fields need attention. Check the messages above.' : 'কিছু ঘর ঠিক করতে হবে। উপরের লাল লেখাগুলো দেখুন।'}</p>}
        <Button type="submit" size="lg" loading={pending} className="mt-5 w-full sm:w-auto">{t('আবেদন জমা দিন', 'Submit application')}</Button>
      </div>
    </form>
  )
}
