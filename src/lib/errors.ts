import type { T } from './i18n'

const MESSAGES: Record<string, [string, string]> = {
  FORBIDDEN: ['এই কাজের অনুমতি আপনার নেই।', 'You do not have permission to do this.'],
  INVALID_STATUS: ['বর্তমান অবস্থায় এই কাজটি করা যাবে না। পাতাটি রিফ্রেশ করুন।', 'That is not possible in the current state. Refresh the page.'],
  STRICT_NOTE_REQUIRED: ['“অন্যান্য” এলাকার ক্ষেত্রে যাচাইয়ের বিবরণ লিখতে হবে।', 'For the “Other” area, write how the address was verified.'],
  REASON_REQUIRED: ['কারণ লিখুন (কমপক্ষে ৫ অক্ষর)।', 'Write a reason (at least 5 characters).'],
  AREA_INACTIVE: ['এই এলাকা এখন সক্রিয় নয়। অন্য এলাকা বাছাই করুন।', 'This area is not active. Choose another area.'],
  LOCALITY_REQUIRED: ['আপনার এলাকার নাম লিখুন।', 'Write the name of your locality.'],
  MOBILE_EXISTS: ['এই মোবাইল নম্বরে আগেই আবেদন করা হয়েছে।', 'This mobile number is already registered.'],
  REQUEST_PENDING: ['আপনার একটি অনুরোধ আগে থেকেই বিবেচনাধীন।', 'You already have a request under review.'],
  NOTHING_TO_CHANGE: ['কোনো তথ্য পরিবর্তন করা হয়নি।', 'Nothing was changed.'],
  LAST_SUPER_ADMIN: ['শেষ সুপার অ্যাডমিনকে সরানো যাবে না।', 'The last Super Admin cannot be removed.'],
  WORKFLOW_ONLY: ['এই তথ্য কেবল অনুমোদন প্রক্রিয়ায় বদলায়।', 'This field changes only through the approval workflow.'],
  NAME_REQUIRED: ['নাম লিখুন অথবা সদস্য বাছাই করুন।', 'Enter a name or choose a member.'],
  OVERPAYMENT: ['বাকি টাকার চেয়ে বেশি জমা নেওয়া যাবে না।', 'The payment is more than the amount due.'],
  REGISTRATION_CLOSED: ['এই টুর্নামেন্টে নিবন্ধন বন্ধ।', 'Registration for this tournament is closed.'],
  ALREADY_REGISTERED: ['আপনি আগেই নিবন্ধন করেছেন।', 'You are already registered.'],
  TEAM_MISMATCH: ['দলটি এই টুর্নামেন্টের নয়।', 'That team is not in this tournament.'],
  PLAYER_IN_PROGRESS: ['আগে চলমান খেলোয়াড়ের নিলাম শেষ করুন।', 'Finish the current player first.'],
  PLAYER_NOT_AVAILABLE: ['খেলোয়াড় নিলামের জন্য প্রস্তুত নন।', 'This player is not available for auction.'],
  AUCTION_NOT_LIVE: ['নিলাম এখন লাইভ নয়।', 'The auction is not live right now.'],
  TIME_UP: ['সময় শেষ। এই খেলোয়াড়ের জন্য আর বিড নেওয়া হচ্ছে না।', 'Time is up for this player.'],
  ALREADY_LEADING: ['সর্বোচ্চ বিড আপনার দলেরই।', 'Your team already has the highest bid.'],
  BID_TOO_LOW: ['আরেকটি বিড আগে এসেছে। নতুন মূল্য দেখে আবার বিড করুন।', 'A higher bid came in first. Check the new price and bid again.'],
  PURSE_EXCEEDED: ['দলের পার্সে এত টাকা নেই।', 'The team does not have enough purse left.'],
  SQUAD_FULL: ['দলের স্কোয়াড পূর্ণ।', 'The squad is full.'],
  NO_BIDS: ['কোনো বিড নেই, তাই বিক্রি করা যাবে না।', 'There are no bids, so this player cannot be sold.'],
  HAS_BIDS: ['বিড আছে, তাই “অবিক্রীত” করা যাবে না।', 'There are bids, so this player cannot be marked unsold.'],
  MATCH_NOT_LIVE: ['ম্যাচ এখন লাইভ নয়।', 'The match is not live.'],
  INNINGS_CLOSED: ['ইনিংস শেষ হয়ে গেছে।', 'The innings is over.'],
  SELECT_BATTER: ['দুই ব্যাটার বাছাই করুন।', 'Choose both batters.'],
  SELECT_BOWLER: ['পরবর্তী ওভারের বোলার বাছাই করুন।', 'Choose the bowler for the next over.'],
  SAME_BATTER: ['স্ট্রাইকার ও নন-স্ট্রাইকার আলাদা হতে হবে।', 'Striker and non-striker must be different.'],
  INVALID_BALL: ['এই রান, অতিরিক্ত ও উইকেটের সমন্বয় সম্ভব নয়।', 'That combination of runs, extras and wicket is not possible.'],
  BATTER_OUT: ['এই ব্যাটার ব্যাট করতে পারবেন না।', 'This batter cannot come in.'],
  CONSECUTIVE_OVER: ['একই বোলার পরপর দুই ওভার করতে পারেন না।', 'A bowler cannot bowl two overs in a row.'],
  PLAYER_NOT_IN_TEAM: ['খেলোয়াড় ওই দলের নন।', 'That player is not in the team.'],
  NOTHING_TO_UNDO: ['বাতিল করার মতো কোনো বল নেই।', 'There is no ball to undo.'],
  WINNER_REQUIRED: ['নকআউট ম্যাচে বিজয়ী দল বাছাই করতে হবে।', 'A knockout match needs a winner.'],
  NEXT_MATCH_STARTED: ['পরের ম্যাচ শুরু হয়ে গেছে, তাই ফল বদলানো যাবে না।', 'The next match has started, so this result is locked.'],
  RATE_LIMITED: ['অনেকবার চেষ্টা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।', 'Too many attempts. Try again in a while.'],
  FILE_INVALID: ['ছবি (JPG, PNG, WebP) বা PDF দিন, সর্বোচ্চ ৩ এমবি।', 'Use a JPG, PNG, WebP or PDF file up to 3 MB.'],
  EMAIL_EXISTS: ['এই ইমেইলে আগেই অ্যাকাউন্ট আছে।', 'An account with this email already exists.'],
  '23505': ['একই তথ্য আগে থেকেই আছে।', 'The same record already exists.'],
  '23503': ['অন্য তথ্যের সাথে যুক্ত থাকায় এটি মুছে ফেলা যাবে না।', 'This record is in use, so it cannot be deleted.'],
  '42501': ['এই কাজের অনুমতি আপনার নেই।', 'You do not have permission to do this.'],
}

/** Turns a database error into a sentence the person can act on. Details go to the server log only. */
export function friendlyError(error: { message?: string; code?: string } | null | undefined, t: T): string {
  const hit = (error?.message && MESSAGES[error.message]) || (error?.code && MESSAGES[error.code])
  if (hit) return t(...hit)
  console.error('Unhandled error', error)
  return t('কাজটি সম্পন্ন হয়নি। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।', 'That did not work. Check your connection and try again.')
}
