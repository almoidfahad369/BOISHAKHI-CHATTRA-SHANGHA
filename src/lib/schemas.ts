import { z } from 'zod'
import type { T } from './i18n'
import type { Field } from './resources'

const toLatin = (v: string) => v.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)))
/** Accepts Bengali digits, spaces, dashes and the +88 prefix. */
export const normalizeMobile = (v: string) => toLatin(v).replace(/[\s-]/g, '').replace(/^\+?88(?=01)/, '')
export const isMobile = (v: string) => /^01[3-9]\d{8}$/.test(normalizeMobile(v))

export const registrationSchema = (t: T) =>
  z.object({
    full_name_bn: z.string().trim().min(2, t('বাংলায় পুরো নাম লিখুন', 'Enter your full name in Bengali')).max(80),
    full_name_en: z.string().trim().min(2, t('ইংরেজিতে পুরো নাম লিখুন', 'Enter your full name in English')).max(80).regex(/^[A-Za-z .'-]+$/, t('শুধু ইংরেজি অক্ষর ব্যবহার করুন', 'Use English letters only')),
    father_name: z.string().trim().min(2, t('পিতার নাম লিখুন', "Enter your father's name")).max(80),
    mother_name: z.string().trim().min(2, t('মাতার নাম লিখুন', "Enter your mother's name")).max(80),
    mobile: z.string().transform(normalizeMobile).refine(isMobile, t('১১ সংখ্যার সঠিক মোবাইল নম্বর দিন', 'Enter a valid 11-digit mobile number')),
    email: z.union([z.literal(''), z.email(t('সঠিক ইমেইল লিখুন', 'Enter a valid email'))]),
    dob: z.string().refine((v) => { const age = (Date.now() - Date.parse(v)) / 31_557_600_000; return age >= 8 && age <= 100 }, t('সঠিক জন্ম তারিখ দিন (বয়স কমপক্ষে ৮)', 'Enter a valid date of birth (minimum age 8)')),
    blood_group: z.enum(['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']),
    profession: z.string().trim().max(80),
    membership_type: z.enum(['general', 'player', 'both']),
    area_id: z.uuid(t('এলাকা বাছাই করুন', 'Choose your area')),
    custom_locality: z.string().trim().max(80),
    full_address: z.string().trim().min(5, t('স্থায়ী ঠিকানা লিখুন', 'Enter your permanent address')).max(300),
    password: z.string().min(8, t('কমপক্ষে ৮ অক্ষরের পাসওয়ার্ড দিন', 'Use at least 8 characters')).max(72),
    consent: z.literal(true, t('তথ্য সঠিক বলে নিশ্চিত করুন', 'Confirm that the details are correct')),
  })
export type RegistrationInput = z.input<ReturnType<typeof registrationSchema>>

/** One validator per admin form, built from the same field list that renders the form. */
export function resourceSchema(fields: Field[], t: T) {
  const required = t('এই ঘরটি পূরণ করুন', 'Fill in this field')
  const shape: Record<string, z.ZodType> = {}
  for (const f of fields) {
    if (f.type === 'bool') shape[f.name] = z.coerce.boolean()
    else if (f.type === 'number') {
      const n = z.preprocess((v) => (v === '' || v === null || v === undefined ? null : Number(toLatin(String(v)))), f.required
        ? z.number(t('সংখ্যা লিখুন', 'Enter a number')).min(f.min ?? 0, t(`কমপক্ষে ${f.min ?? 0}`, `At least ${f.min ?? 0}`)).max(f.max ?? 100_000_000, t(`সর্বোচ্চ ${f.max}`, `At most ${f.max}`))
        : z.number().min(f.min ?? 0).max(f.max ?? 100_000_000).nullable())
      shape[f.name] = n
    } else {
      let s = z.string().trim().max(f.type === 'textarea' ? 20_000 : 500)
      if (f.required) s = s.min(1, required)
      if (f.type === 'color') s = s.regex(/^#[0-9a-fA-F]{6}$/, t('রঙ বাছাই করুন', 'Choose a colour'))
      if (f.type === 'url') s = s.regex(/^(https?:\/\/\S+)?$/, t('https:// দিয়ে শুরু হওয়া লিংক দিন', 'Enter a link that starts with https://'))
      shape[f.name] = z.preprocess((v) => v ?? '', s)
    }
  }
  return z.object(shape)
}
