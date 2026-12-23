import type { T } from './i18n'

export type Option = [value: string, bn: string, en: string]
export const OPTIONS = {
  membershipType: [['general', 'সাধারণ সদস্য', 'General member'], ['player', 'খেলোয়াড়', 'Player'], ['both', 'সদস্য ও খেলোয়াড়', 'Member and player']],
  memberStatus: [['pending', 'অপেক্ষমাণ', 'Pending'], ['area_verified', 'এলাকা যাচাইকৃত', 'Area verified'], ['approved', 'অনুমোদিত', 'Approved'], ['rejected', 'প্রত্যাখ্যাত', 'Rejected']],
  blood: [['A+', 'A+', 'A+'], ['A-', 'A-', 'A-'], ['B+', 'B+', 'B+'], ['B-', 'B-', 'B-'], ['AB+', 'AB+', 'AB+'], ['AB-', 'AB-', 'AB-'], ['O+', 'O+', 'O+'], ['O-', 'O-', 'O-']],
  noticeCategory: [['general', 'সাধারণ', 'General'], ['meeting', 'সভা', 'Meeting'], ['tournament', 'টুর্নামেন্ট', 'Tournament'], ['fee', 'চাঁদা', 'Fees'], ['urgent', 'জরুরি', 'Urgent']],
  audience: [['public', 'সবার জন্য', 'Everyone'], ['members', 'শুধু সদস্য', 'Members only']],
  eventAudience: [['public', 'সবার জন্য', 'Everyone'], ['members', 'শুধু সদস্য', 'Members only'], ['committee', 'নির্দিষ্ট কমিটি', 'One committee']],
  eventKind: [['event', 'অনুষ্ঠান', 'Event'], ['meeting', 'সভা', 'Meeting'], ['practice', 'অনুশীলন', 'Practice'], ['ceremony', 'সংবর্ধনা', 'Ceremony']],
  galleryKind: [['photo', 'ছবি', 'Photo'], ['video', 'ভিডিও', 'Video']],
  galleryCategory: [['cricket', 'ক্রিকেট', 'Cricket'], ['football', 'ফুটবল', 'Football'], ['badminton', 'ব্যাডমিন্টন', 'Badminton'], ['event', 'অনুষ্ঠান', 'Events'], ['other', 'অন্যান্য', 'Other']],
  tournamentFormat: [['t20_auction', 'নিলামভিত্তিক লিগ (BPL ধাঁচ)', 'Auction league (BPL style)'], ['league', 'লিগ', 'League'], ['league_knockout', 'লিগ ও নকআউট', 'League and knockout'], ['knockout', 'নকআউট', 'Knockout'], ['singles', 'একক', 'Singles'], ['doubles', 'দ্বৈত', 'Doubles'], ['event', 'একদিনের প্রতিযোগিতা', 'One-day event']],
  tournamentStatus: [['draft', 'খসড়া', 'Draft'], ['registration', 'নিবন্ধন চলছে', 'Registration open'], ['auction', 'নিলাম', 'Auction'], ['ongoing', 'চলমান', 'Ongoing'], ['completed', 'সমাপ্ত', 'Completed'], ['cancelled', 'বাতিল', 'Cancelled']],
  playerCategory: [['A', 'এ', 'A'], ['B', 'বি', 'B'], ['C', 'সি', 'C'], ['Uncapped', 'আনক্যাপড', 'Uncapped']],
  playerRole: [['batsman', 'ব্যাটসম্যান', 'Batsman'], ['bowler', 'বোলার', 'Bowler'], ['all_rounder', 'অলরাউন্ডার', 'All-rounder'], ['wicket_keeper', 'উইকেটরক্ষক', 'Wicket-keeper'], ['player', 'খেলোয়াড়', 'Player'], ['goalkeeper', 'গোলরক্ষক', 'Goalkeeper']],
  playerStatus: [['registered', 'যাচাইয়ের অপেক্ষায়', 'Awaiting review'], ['available', 'নিলামের জন্য প্রস্তুত', 'Available'], ['sold', 'দলভুক্ত', 'In a team'], ['unsold', 'অবিক্রীত', 'Unsold'], ['withdrawn', 'প্রত্যাহার', 'Withdrawn']],
  matchStage: [['group', 'গ্রুপ পর্ব', 'Group stage'], ['round', 'রাউন্ড', 'Round'], ['quarter', 'কোয়ার্টার ফাইনাল', 'Quarter-final'], ['semi', 'সেমিফাইনাল', 'Semi-final'], ['third_place', 'তৃতীয় স্থান', 'Third place'], ['final', 'ফাইনাল', 'Final']],
  matchStatus: [['scheduled', 'নির্ধারিত', 'Scheduled'], ['live', 'লাইভ', 'Live'], ['completed', 'সমাপ্ত', 'Completed'], ['abandoned', 'পরিত্যক্ত', 'Abandoned']],
  wicket: [['bowled', 'বোল্ড', 'Bowled'], ['caught', 'ক্যাচ', 'Caught'], ['lbw', 'এলবিডব্লিউ', 'LBW'], ['stumped', 'স্টাম্পড', 'Stumped'], ['run_out', 'রান আউট', 'Run out'], ['hit_wicket', 'হিট উইকেট', 'Hit wicket']],
  footballEvent: [['goal', 'গোল', 'Goal'], ['penalty', 'পেনাল্টি গোল', 'Penalty goal'], ['own_goal', 'আত্মঘাতী গোল', 'Own goal'], ['yellow', 'হলুদ কার্ড', 'Yellow card'], ['red', 'লাল কার্ড', 'Red card']],
  incomeCategory: [['sponsorship', 'স্পনসরশিপ', 'Sponsorship'], ['donation', 'অনুদান', 'Donation'], ['entry_fee', 'এন্ট্রি ফি', 'Entry fee'], ['other', 'অন্যান্য', 'Other']],
  expenseCategory: [['prize', 'পুরস্কার', 'Prizes'], ['equipment', 'সরঞ্জাম', 'Equipment'], ['venue', 'মাঠ ও ভেন্যু', 'Venue'], ['transport', 'যাতায়াত', 'Transport'], ['food', 'খাবার', 'Food'], ['official', 'ম্যাচ অফিসিয়াল', 'Match officials'], ['other', 'অন্যান্য', 'Other']],
  financeCategory: [['member_fee', 'সদস্য চাঁদা', 'Member fee'], ['sponsorship', 'স্পনসরশিপ', 'Sponsorship'], ['donation', 'অনুদান', 'Donation'], ['entry_fee', 'এন্ট্রি ফি', 'Entry fee'], ['prize', 'পুরস্কার', 'Prizes'], ['equipment', 'সরঞ্জাম', 'Equipment'], ['venue', 'মাঠ ও ভেন্যু', 'Venue'], ['transport', 'যাতায়াত', 'Transport'], ['food', 'খাবার', 'Food'], ['official', 'ম্যাচ অফিসিয়াল', 'Match officials'], ['other', 'অন্যান্য', 'Other']],
  payMethod: [['cash', 'নগদ', 'Cash'], ['bkash', 'বিকাশ', 'bKash'], ['nagad', 'নগদ (মোবাইল)', 'Nagad'], ['rocket', 'রকেট', 'Rocket'], ['bank', 'ব্যাংক', 'Bank']],
  feeStatus: [['paid', 'পরিশোধিত', 'Paid'], ['partial', 'আংশিক', 'Part paid'], ['due', 'বাকি', 'Due'], ['overdue', 'মেয়াদোত্তীর্ণ', 'Overdue'], ['waived', 'মওকুফ', 'Waived']],
  frequency: [['once', 'এককালীন', 'One time'], ['monthly', 'মাসিক', 'Monthly'], ['yearly', 'বার্ষিক', 'Yearly']],
  attendance: [['present', 'উপস্থিত', 'Present'], ['late', 'বিলম্বে', 'Late'], ['absent', 'অনুপস্থিত', 'Absent'], ['excused', 'ছুটি', 'Excused']],
  rsvp: [['going', 'যাব', 'Going'], ['maybe', 'হয়তো', 'Maybe'], ['not_going', 'যাব না', 'Not going']],
  feedbackKind: [['complaint', 'অভিযোগ', 'Complaint'], ['suggestion', 'পরামর্শ', 'Suggestion']],
  feedbackStatus: [['open', 'নতুন', 'Open'], ['in_review', 'বিবেচনাধীন', 'In review'], ['resolved', 'সমাধান হয়েছে', 'Resolved'], ['closed', 'বন্ধ', 'Closed']],
  engine: [['generic', 'সাধারণ (ফলাফল তালিকা)', 'Generic (result list)'], ['cricket', 'ক্রিকেট', 'Cricket'], ['football', 'ফুটবল (গোল)', 'Football (goals)'], ['badminton', 'ব্যাডমিন্টন (সেট)', 'Badminton (sets)']],
  committeeKind: [['executive', 'কার্যনির্বাহী', 'Executive'], ['sub', 'উপ-কমিটি', 'Sub-committee']],
} satisfies Record<string, Option[]>

export type OptionKey = keyof typeof OPTIONS
export const label = (key: OptionKey, value: string | null | undefined, t: T) => {
  const hit = (OPTIONS[key] as Option[]).find((o) => o[0] === value)
  return hit ? t(hit[1], hit[2]) : value ?? '—'
}

export type Tone = 'green' | 'red' | 'gold' | 'neutral' | 'solid'
export const TONE: Record<string, Tone> = {
  approved: 'green', paid: 'green', completed: 'neutral', present: 'green', sold: 'green', resolved: 'green', sent: 'green', ongoing: 'green', income: 'green',
  rejected: 'red', overdue: 'red', live: 'solid', absent: 'red', unsold: 'red', failed: 'red', urgent: 'red', cancelled: 'red', expense: 'red',
  pending: 'gold', area_verified: 'gold', partial: 'gold', due: 'gold', auction: 'gold', registration: 'gold', late: 'gold', open: 'gold', in_review: 'gold', queued: 'gold', registered: 'gold',
}
